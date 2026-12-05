import { NextRequest, NextResponse } from 'next/server';
import { createClient } from '@/lib/supabase/server';
import { createOrder } from '@/lib/orders';
import { sendOrderConfirmationEmail, sendNewOrderNotificationToAdmin } from '@/lib/email';
import { checkRateLimit, getClientIp } from '@/lib/rate-limit';
import { recordOrderEvent, getRequestContext } from '@/lib/evidence';
import { verifyCheckoutToken } from '@/lib/checkout-verification';
import { validateMendozaPhone, PHONE_ERROR_MESSAGE } from '@/lib/validation/phone';
import type { CartItem, GuestCheckoutData } from '@/types';
import { calcItemSubtotal, getEffectivePrice } from '@/lib/pricing';

export async function POST(req: NextRequest) {
  // Rate limiting: max 10 cash orders per IP per 15 minutes
  const ip = getClientIp(req);
  const rl = await checkRateLimit(`cash-order:${ip}`, 10, 15 * 60 * 1000);
  if (!rl.allowed) {
    return NextResponse.json(
      { error: 'Demasiadas solicitudes. Esperá unos minutos e intentá nuevamente.' },
      {
        status: 429,
        headers: { 'Retry-After': String(Math.ceil((rl.resetAt - Date.now()) / 1000)) },
      }
    );
  }

  const body = await req.json() as {
    items: CartItem[];
    total: number;
    guest?: GuestCheckoutData;
    delivery?: { tipoEntrega: 'retiro' | 'envio'; zona?: string; direccion?: string };
    promoCode?: string;
    contactToken?: string;
  };

  const { items, total, guest, delivery, promoCode, contactToken } = body;

  if (!items?.length || !total) {
    return NextResponse.json({ error: 'Datos de pedido inválidos' }, { status: 400 });
  }

  // Check if user is logged in
  const supabase = await createClient();
  const { data: { user } } = await supabase.auth.getUser();

  if (user && !user.email_confirmed_at) {
    return NextResponse.json(
      { error: 'Tenés que confirmar tu email para completar la compra. Revisá tu casilla o reenvialo desde tu perfil.' },
      { status: 403 }
    );
  }

  if (!user && guest) {
    // Guest email must be verified with a one-time code (same rule as MP checkout)
    if (!contactToken || !verifyCheckoutToken(contactToken, guest.email)) {
      return NextResponse.json(
        { error: 'Necesitamos confirmar tu email antes de completar la compra.', needsEmailVerification: true },
        { status: 403 }
      );
    }
    // Mendoza phone number, normalized to digits (e.g. "2614953456").
    const phone = validateMendozaPhone(guest.telefono);
    if (!phone.valid) {
      return NextResponse.json({ error: PHONE_ERROR_MESSAGE }, { status: 400 });
    }
    guest.telefono = phone.normalized!;
  }

  let profileSnapshot: { nombre?: string | null; email?: string | null; telefono?: string | null } | undefined;
  if (user) {
    const { data: profile } = await supabase
      .from('profiles')
      .select('nombre, telefono')
      .eq('id', user.id)
      .single();
    profileSnapshot = { nombre: profile?.nombre, email: user.email, telefono: profile?.telefono };
  }

  try {
    // ── Verify prices server-side against the database ────────────────────
    const productIds = items.map((i) => i.id);
    const { data: dbProducts, error: dbError } = await supabase
      .from('products')
      .select('id, precio, descuento, promo_label, activo')
      .in('id', productIds);

    if (dbError || !dbProducts) {
      return NextResponse.json({ error: 'No se pudo verificar los precios. Intentá nuevamente.' }, { status: 500 });
    }

    const productMap = new Map(dbProducts.map((p) => [p.id, p]));
    const verifiedItems: CartItem[] = items.map((item) => {
      const dbProduct = productMap.get(item.id);
      if (!dbProduct || !dbProduct.activo) {
        throw new Error(`El producto "${item.nombre}" ya no está disponible.`);
      }
      return {
        ...item,
        precio: getEffectivePrice(dbProduct.precio, dbProduct.descuento),
        promo_label: dbProduct.promo_label,
      };
    });
    const verifiedTotal = verifiedItems.reduce(
      (sum, i) => sum + calcItemSubtotal(i.precio, i.quantity, i.promo_label),
      0,
    );
    // ─────────────────────────────────────────────────────────────────────

    // ── Validate promo code server-side ────────────────────────────────────
    let promoDiscount = 0;
    let validatedPromoCode: string | undefined;
    if (promoCode?.trim() && user) {
      // Only logged-in users can have promo codes
      const { data: promoData } = await supabase
        .from('promo_codes')
        .select('code, discount, min_order, used, email')
        .eq('code', promoCode.trim().toUpperCase())
        .eq('used', false)
        .maybeSingle();
      // Ownership check + use verifiedTotal (never client-supplied total)
      if (
        promoData &&
        promoData.email.toLowerCase() === user.email!.toLowerCase() &&
        verifiedTotal >= promoData.min_order
      ) {
        promoDiscount = promoData.discount;
        validatedPromoCode = promoData.code;
      }
    }
    const finalTotal = Math.max(0, verifiedTotal - promoDiscount);
    // ───────────────────────────────────────────────────────────────────────

    const order = await createOrder({
      items: verifiedItems,
      total: finalTotal,
      userId: user?.id,
      guest: !user ? guest : undefined,
      delivery: user ? delivery : undefined,
      profile: profileSnapshot,
      formaPago: 'efectivo',
      promoCode: validatedPromoCode,
      promoDescuento: promoDiscount > 0 ? promoDiscount : undefined,
      contactVerified: true,
    });

    await recordOrderEvent(order.id, 'cash_order_created', {
      source: 'client',
      ctx: getRequestContext(req),
      detail: { total: finalTotal, items: verifiedItems.length },
    });

    // Mark promo code as used immediately (cash — no async payment confirmation)
    if (validatedPromoCode) {
      const { markPromoCodeUsed } = await import('@/lib/orders');
      await markPromoCodeUsed(validatedPromoCode, order.id).catch(() => {});
    }

    // Send confirmation email immediately for cash orders
    if (order.guest_email) {
      const entregaInfo = !user ? guest : delivery;
      sendOrderConfirmationEmail({
        to: order.guest_email,
        nombre: order.guest_nombre ?? null,
        orderId: order.id,
        items,
        total: finalTotal,
        tipoEntrega: entregaInfo?.tipoEntrega ?? null,
        zona: entregaInfo?.tipoEntrega === 'envio' ? (entregaInfo.zona ?? null) : null,
        direccion: entregaInfo?.tipoEntrega === 'envio' ? (entregaInfo.direccion ?? null) : null,
        formaPago: 'efectivo',
      }).catch(() => {});
    }

    // Notify admin about the new cash order
    const adminEmail = order.guest_email;
    if (adminEmail) {
      const entregaInfo = !user ? guest : delivery;
      sendNewOrderNotificationToAdmin({
        nombre: order.guest_nombre ?? null,
        email: adminEmail,
        telefono: order.guest_telefono ?? null,
        orderId: order.id,
        items,
        total: finalTotal,
        tipoEntrega: entregaInfo?.tipoEntrega ?? null,
        zona: entregaInfo?.tipoEntrega === 'envio' ? (entregaInfo.zona ?? null) : null,
        direccion: entregaInfo?.tipoEntrega === 'envio' ? (entregaInfo.direccion ?? null) : null,
        formaPago: 'efectivo',
        metodoPago: 'Efectivo',
      }).catch(() => {});
    }

    return NextResponse.json({ orderId: order.id });
  } catch (err) {
    const msg = err instanceof Error ? err.message : 'Error al crear pedido';
    return NextResponse.json({ error: msg }, { status: 500 });
  }
}
