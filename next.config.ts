import type { NextConfig } from "next";
import { securityHeaders } from "./lib/security-headers";

const nextConfig: NextConfig = {
  experimental: {
  },
  cacheComponents: true,
  images: {
    // Las imágenes se sirven tal cual (sin Image Optimization de Vercel) para no
    // consumir transformaciones del plan gratuito. Las de public/images se
    // achican con `pnpm optimize-images` y las subidas desde el admin se
    // achican en /api/admin/upload-image.
    unoptimized: true,
    minimumCacheTTL: 60 * 60 * 24 * 30,
    remotePatterns: [
      {
        protocol: 'https',
        hostname: '*.supabase.co',
        pathname: '/storage/v1/object/public/**',
      },
    ],
  },
  async headers() {
    return [
      {
        source: '/(.*)',
        headers: securityHeaders,
      },
    ];
  },
};

export default nextConfig;
