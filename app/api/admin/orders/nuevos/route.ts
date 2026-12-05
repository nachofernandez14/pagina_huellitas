import { NextRequest, NextResponse } from 'next/server';
import { requireAdmin } from '@/lib/auth';

// GET /api/admin/orders/nuevos?since=ISO
// Pedidos web confirmados desde `since`: pago MP aprobado, o pedido en efectivo.
export async function GET(req: NextRequest) {
  const admin = await requireAdmin();
  if (!admin) return NextResponse.json({ error: 'No autorizado' }, { status: 403 });

  const since = req.nextUrl.searchParams.get('since');
  const sinceDate = since ? new Date(since) : null;
  if (!sinceDate || Number.isNaN(sinceDate.getTime())) {
    return NextResponse.json({ error: 'since inválido' }, { status: 400 });
  }
  const sinceIso = sinceDate.toISOString();

  const { data, error } = await admin
    .from('orders')
    .select('id, created_at, total, guest_nombre, forma_pago, tipo_entrega, productos, payment_verified_at')
    .eq('canal', 'web')
    .or(
      `and(payment_verified_at.gte.${sinceIso},payment_status.eq.approved),` +
      `and(forma_pago.eq.efectivo,created_at.gte.${sinceIso})`
    )
    .order('created_at', { ascending: false })
    .limit(20);

  if (error) return NextResponse.json({ error: error.message }, { status: 500 });

  const orders = (data ?? []).map((o) => ({
    id: o.id,
    created_at: o.created_at,
    total: o.total,
    guest_nombre: o.guest_nombre,
    forma_pago: o.forma_pago,
    tipo_entrega: o.tipo_entrega,
    items: Array.isArray(o.productos) ? o.productos.length : 0,
  }));

  return NextResponse.json({ orders, serverTime: new Date().toISOString() });
}
