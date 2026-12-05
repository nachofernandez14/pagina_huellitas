// Security headers compartidos entre next.config.ts (respuestas normales) y
// proxy.ts (redirect apex -> www), para que TODA respuesta incluya CSP.
// Next.js no aplica los headers() de next.config a las respuestas de redirects(),
// por eso el redirect del dominio sin www se hace en el proxy con estos headers.
export type SecurityHeader = { key: string; value: string };

export const securityHeaders: SecurityHeader[] = [
  { key: 'X-Frame-Options',        value: 'SAMEORIGIN' },
  { key: 'X-Content-Type-Options', value: 'nosniff' },
  { key: 'X-XSS-Protection',       value: '1; mode=block' },
  { key: 'Referrer-Policy',        value: 'strict-origin-when-cross-origin' },
  { key: 'Permissions-Policy',     value: 'camera=(), microphone=(), geolocation=()' },
  {
    key: 'Strict-Transport-Security',
    value: 'max-age=63072000; includeSubDomains; preload',
  },
  {
    key: 'Cross-Origin-Resource-Policy',
    value: 'cross-origin',
  },
  {
    key: 'Cross-Origin-Embedder-Policy',
    value: 'unsafe-none',
  },
  {
    key: 'Cross-Origin-Opener-Policy',
    value: 'unsafe-none',
  },
  {
    key: 'Content-Security-Policy',
    value: [
      "default-src 'self'",
      "script-src 'self' 'unsafe-inline' 'unsafe-eval' https://sdk.mercadopago.com https://challenges.cloudflare.com",
      "style-src 'self' 'unsafe-inline' https://fonts.googleapis.com https://challenges.cloudflare.com",
      "font-src 'self' https://fonts.gstatic.com",
      "img-src 'self' data: blob: https://*.supabase.co https://http2.mlstatic.com https://challenges.cloudflare.com",
      "connect-src 'self' https://*.supabase.co wss://*.supabase.co https://api.mercadopago.com",
      "frame-src https://www.mercadopago.com.ar https://www.mercadopago.com https://challenges.cloudflare.com https://maps.google.com https://www.google.com",
      "base-uri 'self'",
      "form-action 'self'",
    ].join('; '),
  },
];

/** Setea todos los security headers en una respuesta y la devuelve. */
export function applySecurityHeaders<T extends { headers: { set: (key: string, value: string) => void } }>(
  response: T
): T {
  for (const { key, value } of securityHeaders) {
    response.headers.set(key, value);
  }
  return response;
}
