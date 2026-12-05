/**
 * Precio efectivo de un producto: si tiene descuento válido (0 < descuento < precio)
 * se cobra el descuento, si no el precio de lista. Usado por carrito y por el servidor
 * al verificar precios, para que ambos coincidan con lo que muestra la ficha del producto.
 */
export function getEffectivePrice(
  precio: number | null | undefined,
  descuento?: number | null,
): number {
  const base = Number(precio ?? 0);
  const disc = Number(descuento ?? 0);
  return disc > 0 && disc < base ? disc : base;
}

export function hasDiscount(
  precio: number | null | undefined,
  descuento?: number | null,
): boolean {
  return precio != null && descuento != null && descuento > 0 && descuento < precio;
}

export function getDiscountPercent(
  precio: number | null | undefined,
  descuento?: number | null,
): number {
  if (!hasDiscount(precio, descuento)) return 0;
  return Math.round((1 - Number(descuento) / Number(precio)) * 100);
}

export function getKgValue(kg?: string | null): number {
  return parseFloat((kg ?? '').replace(',', '.')) || 0;
}

/**
 * Parses an "NxM" promo label (e.g. "5x4", "3x2") and returns the
 * correct subtotal for a given quantity: groups of N are charged as M.
 */
export function calcItemSubtotal(
  precio: number,
  quantity: number,
  promo_label?: string | null,
): number {
  if (promo_label) {
    const m = promo_label.match(/^(\d+)[xX](\d+)$/);
    if (m) {
      const buy = parseInt(m[1], 10);
      const pay = parseInt(m[2], 10);
      if (pay < buy && buy > 0) {
        const groups = Math.floor(quantity / buy);
        const remainder = quantity % buy;
        return (groups * pay + remainder) * precio;
      }
    }
  }
  return precio * quantity;
}
