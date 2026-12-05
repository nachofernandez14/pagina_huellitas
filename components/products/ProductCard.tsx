'use client';

import Image from 'next/image';
import Link from 'next/link';
import { useState } from 'react';
import { useCart } from '@/context/CartContext';
import type { Product } from '@/types';
import { productUrl } from '@/lib/slug';
import { getDiscountPercent, getEffectivePrice, getKgValue, hasDiscount } from '@/lib/pricing';
import styles from './ProductCard.module.css';

interface Props {
  product: Product;
  /** All products in the group (same nombre). If provided and length > 1, shows "Ver opciones" instead of add-to-cart. */
  groupProducts?: Product[];
  imageSizes?: string;
  priority?: boolean;
}

const GRID_IMAGE_SIZES = '(max-width: 375px) calc(100vw - 40px), (max-width: 551px) calc((100vw - 56px) / 2), (max-width: 727px) calc((100vw - 72px) / 3), (max-width: 768px) calc((100vw - 88px) / 4), (max-width: 991px) calc((100vw - 88px) / 3), (max-width: 1199px) calc((100vw - 112px) / 4), 272px';

function formatPrice(n: number | null): string {
  if (n === null) return 'Consultar precio';
  return new Intl.NumberFormat('es-AR', {
    style: 'currency',
    currency: 'ARS',
    maximumFractionDigits: 0,
  }).format(n);
}

export default function ProductCard({ product, groupProducts, imageSizes, priority }: Props) {
  const { addItem } = useCart();

  const productHref = productUrl(product.slug, product.id);

  const isGroup = !!groupProducts && groupProducts.length > 1;
  const variants = isGroup ? groupProducts! : [product];

  const discounted = hasDiscount(product.precio, product.descuento);
  const percent = getDiscountPercent(product.precio, product.descuento);
  const rawPrice = getEffectivePrice(product.precio, product.descuento);
  const price = rawPrice > 0 ? rawPrice : null;

  let bestId: string | null = null;
  let bestPerKg = Infinity;
  if (isGroup) {
    for (const v of variants) {
      const kg = getKgValue(v.kg);
      if (kg > 0 && v.precio != null) {
        const perKg = getEffectivePrice(v.precio, v.descuento) / kg;
        if (perKg < bestPerKg) {
          bestPerKg = perKg;
          bestId = v.id;
        }
      }
    }
  }

  const imageSrc = product.imagen
    ? product.imagen.startsWith('http')
      ? product.imagen
      : `/images/${product.imagen}`
    : '/images/no-image.svg';

  const [imgSrc, setImgSrc] = useState(imageSrc);
  const [imgFailed, setImgFailed] = useState(false);

  // Improved alt text for SEO
  const altText = `${product.nombre}${product.kg ? ` ${product.kg}` : ''} - ${product.categoria} - Petshop Huellitas Mendoza`;

  const outOfStock = product.stock === 0;
  const noPrice = price === null;

  return (
    <article className={`card ${styles.card}`}>
      <Link href={productHref} className={styles.imgWrap}>
        <Image
          src={imgSrc}
          alt={altText}
          fill
          sizes={imageSizes ?? GRID_IMAGE_SIZES}
          className={styles.img}
          priority={priority}
          loading={priority ? undefined : 'lazy'}
          unoptimized={imgFailed}
          onError={() => {
            if (!imgFailed) {
              setImgSrc('/images/no-image.svg');
              setImgFailed(true);
            }
          }}
        />
        {discounted && <span className={styles.discountBadge}>-{percent}% OFF</span>}
        {product.promo_label && (
          <span className={styles.promoBadge}>{product.promo_label}</span>
        )}
        {product.kg_regalo && (
          <div className={styles.giftBanner}>
            <svg width="12" height="12" viewBox="0 0 24 24" fill="currentColor" style={{ flexShrink: 0 }}>
              <path d="M20 12v10H4V12M22 7H2v5h20V7zM12 22V7M12 7H7.5a2.5 2.5 0 0 1 0-5C11 2 12 7 12 7zM12 7h4.5a2.5 2.5 0 0 0 0-5C13 2 12 7 12 7z"/>
            </svg>
            <span>+{product.kg_regalo} GRATIS</span>
          </div>
        )}
      </Link>

      <div className={styles.body}>
        <span className={styles.categoria}>{product.categoria}</span>
        <Link href={productHref}>
          <h3 className={styles.nombre}>{product.nombre}</h3>
        </Link>

        {variants.some((v) => v.kg) && (
          <div className={styles.chips}>
            {variants.filter((v) => v.kg).map((v) => (
              <span
                key={v.id}
                className={`${styles.chip} ${v.id === product.id && !isGroup ? styles.chipActive : ''} ${v.stock === 0 ? styles.chipOut : ''}`}
              >
                {v.kg}
                {v.id === bestId && <span className={styles.bestTag}>Mejor $/kg</span>}
              </span>
            ))}
          </div>
        )}

        <div className={styles.priceBlock}>
          {discounted && <span className={styles.priceOriginal}>{formatPrice(product.precio)}</span>}
          <span className={styles.price}>{formatPrice(price)}</span>
        </div>

        {!isGroup && (
          <p className={outOfStock ? styles.stockOut : product.stock <= 10 ? styles.stockLow : styles.stockOk}>
            {outOfStock
              ? 'Sin stock'
              : product.stock <= 10
                ? `Quedan ${product.stock} unidad${product.stock === 1 ? '' : 'es'}`
                : 'En stock'}
          </p>
        )}

        <div className={styles.footer}>
          {isGroup ? (
            <Link href={productHref} className={`btn btn-primary ${styles.addBtn}`}>
              Ver opciones
            </Link>
          ) : (
            <button
              className={`btn btn-primary ${styles.addBtn}`}
              onClick={() => addItem(product)}
              disabled={outOfStock || noPrice}
              aria-label={outOfStock ? 'Agotado' : noPrice ? 'Consultar precio' : 'Agregar al carrito'}
            >
              {outOfStock ? (
                'Agotado'
              ) : noPrice ? (
                'Consultar precio'
              ) : (
                <>
                  <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                    <path d="M6 2 3 6v14a2 2 0 0 0 2 2h14a2 2 0 0 0 2-2V6l-3-4Z" />
                    <path d="M3 6h18" />
                    <path d="M16 10a4 4 0 0 1-8 0" />
                  </svg>
                  Agregar al carrito
                </>
              )}
            </button>
          )}
        </div>
      </div>
    </article>
  );
}
