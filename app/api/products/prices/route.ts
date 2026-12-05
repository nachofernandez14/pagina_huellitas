import { NextRequest, NextResponse } from 'next/server';
import { createClient } from '@/lib/supabase/server';

// POST /api/products/prices  { ids: string[] } — precios vigentes para refrescar el carrito
export async function POST(req: NextRequest) {
  const body = await req.json().catch(() => null);
  const ids: unknown[] = Array.isArray(body?.ids) ? body.ids : [];
  const validIds = ids.filter((id): id is string => typeof id === 'string').slice(0, 100);
  if (validIds.length === 0) return NextResponse.json({ products: [] });

  const supabase = await createClient();
  const { data, error } = await supabase
    .from('products')
    .select('id, precio, descuento, promo_label, activo')
    .in('id', validIds);

  if (error) return NextResponse.json({ error: 'No se pudieron actualizar los precios' }, { status: 500 });

  return NextResponse.json({ products: data ?? [] });
}
