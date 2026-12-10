#!/usr/bin/env node
/**
 * Achica las imágenes de public/images al tamaño en que se muestran (x2 para retina),
 * para poder servirlas sin el Image Optimization de Vercel (images.unoptimized = true).
 *
 * Uso:  node scripts/optimize-images.mjs            (procesa public/images)
 *       node scripts/optimize-images.mjs --dry-run  (solo muestra qué haría)
 *
 * Reglas:
 *  - Las imágenes que se referencian desde el código (hero, categorías, marcas, logo,
 *    perro perdido) se exportan a .webp con un ancho fijo. El original se borra,
 *    salvo logo_huellitas.png, que se mantiene como PNG de 512px para Open Graph.
 *  - Las fotos de productos (subcarpetas y sueltas) mantienen nombre y formato,
 *    porque sus rutas están guardadas en la base de datos. Solo se achican a 800px
 *    de lado máximo y se recomprimen. Si el resultado pesa más, se deja el original.
 *  - Favicons, SVG y GIF no se tocan.
 *
 * Es idempotente: correrlo dos veces no vuelve a perder calidad visible.
 */
import { readdir, stat, unlink, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import sharp from 'sharp';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', 'public', 'images');
const DRY = process.argv.includes('--dry-run');

const PRODUCT_MAX = 800;
const WEBP_QUALITY = 82;

/** Archivos referenciados desde el código: ruta relativa → ancho de salida en WebP. */
const TO_WEBP = {
  'c1.png': 1920,
  'c2.png': 1920,
  'c3.png': 1920,
  'perro_perdido.jpg': 800,
  'logo_huellitas.png': 256,
};
const TO_WEBP_DIRS = {
  categorias: 360, // se muestra a 180px como máximo
  marcas: 280,     // se muestra a 130x70 como máximo
};
/** Se conservan en su formato además de la versión WebP. */
const KEEP_ORIGINAL = { 'logo_huellitas.png': 512 };

const SKIP = /^favicon|\.(svg|gif)$/i;
const RASTER = /\.(png|jpe?g|jfif|webp)$/i;

let before = 0;
let after = 0;

async function walk(dir) {
  const out = [];
  for (const entry of await readdir(dir, { withFileTypes: true })) {
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) out.push(...(await walk(full)));
    else out.push(full);
  }
  return out;
}

function webpName(rel) {
  return rel.replace(/\.[^.]+$/, '.webp');
}

async function toWebp(full, rel, width) {
  const target = path.join(ROOT, webpName(rel));
  const buf = await sharp(full)
    .rotate()
    .resize({ width, withoutEnlargement: true })
    .webp({ quality: WEBP_QUALITY, effort: 6 })
    .toBuffer();
  const orig = (await stat(full)).size;
  before += orig;
  after += buf.length;
  console.log(`webp   ${rel} → ${webpName(rel)}  ${kb(orig)} → ${kb(buf.length)}`);
  if (DRY) return;
  await writeFile(target, buf);

  const base = path.basename(rel);
  if (KEEP_ORIGINAL[base]) {
    const keep = await reencode(full, KEEP_ORIGINAL[base]);
    if (keep && keep.length < orig) await writeFile(full, keep);
    console.log(`  + se conserva ${rel} a ${KEEP_ORIGINAL[base]}px`);
    after += keep && keep.length < orig ? keep.length : orig;
  } else if (target !== full) {
    await unlink(full);
  }
}

/** Mismo formato, máximo `max` px de lado. */
async function reencode(full, max) {
  const img = sharp(full).rotate();
  const meta = await img.metadata();
  const resized = img.resize({ width: max, height: max, fit: 'inside', withoutEnlargement: true });
  switch (meta.format) {
    case 'png':
      // Sin paleta: compresión sin pérdida, para no generar bandas en fotos.
      return resized.png({ compressionLevel: 9, adaptiveFiltering: true }).toBuffer();
    case 'jpeg':
      return resized.jpeg({ quality: 82, mozjpeg: true }).toBuffer();
    case 'webp':
      return resized.webp({ quality: WEBP_QUALITY, effort: 6 }).toBuffer();
    default:
      return null;
  }
}

async function shrinkInPlace(full, rel) {
  const orig = (await stat(full)).size;
  const meta = await sharp(full).metadata();
  const big = Math.max(meta.width ?? 0, meta.height ?? 0) > PRODUCT_MAX;
  before += orig;
  // Si ya está al tamaño correcto, solo se recomprimen PNG (sin pérdida).
  // JPEG y WebP chicos se dejan como están para no recomprimir con pérdida dos veces.
  if (!big && meta.format !== 'png') {
    after += orig;
    return;
  }
  const buf = await reencode(full, PRODUCT_MAX);
  // Solo se reemplaza si achica de verdad.
  if (!buf || buf.length >= orig * 0.95) {
    after += orig;
    return;
  }
  after += buf.length;
  console.log(`resize ${rel}  ${meta.width}x${meta.height}  ${kb(orig)} → ${kb(buf.length)}`);
  if (!DRY) await writeFile(full, buf);
}

function kb(n) {
  return `${Math.round(n / 1024)} KB`;
}

const files = await walk(ROOT);
for (const full of files) {
  const rel = path.relative(ROOT, full).split(path.sep).join('/');
  const base = path.basename(rel);
  if (SKIP.test(base) || !RASTER.test(base)) continue;

  const dir = rel.includes('/') ? rel.split('/')[0] : '';
  try {
    if (!dir && TO_WEBP[base]) await toWebp(full, rel, TO_WEBP[base]);
    else if (TO_WEBP_DIRS[dir]) await toWebp(full, rel, TO_WEBP_DIRS[dir]);
    else await shrinkInPlace(full, rel);
  } catch (err) {
    console.error(`ERROR  ${rel}: ${err.message}`);
  }
}

console.log(`\nTotal: ${(before / 1048576).toFixed(1)} MB → ${(after / 1048576).toFixed(1)} MB${DRY ? ' (dry run)' : ''}`);
