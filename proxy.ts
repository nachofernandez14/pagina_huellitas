import { createServerClient } from '@supabase/ssr';
import { NextResponse, type NextRequest } from 'next/server';
import { isValidCategorySlug } from '@/lib/seo/categories';
import { authCookieOptions } from '@/lib/supabase/cookies-options';
import { applySecurityHeaders } from '@/lib/security-headers';

export async function proxy(request: NextRequest) {
  const { pathname, searchParams } = request.nextUrl;

  // Redirect apex -> www con security headers incluidos.
  // El redirect a nivel de dominio de Vercel no permite agregar headers, y una
  // respuesta 308 sin Content-Security-Policy hace que scanners como Aikido
  // marquen el sitio. Este redirect sale de la app y lleva todos los headers.
  const hostHeader = request.headers.get('host') ?? request.nextUrl.host;
  const hostname = hostHeader.split(':')[0];
  if (hostname === 'petshophuellitas.com') {
    const url = request.nextUrl.clone();
    url.protocol = 'https:';
    url.hostname = 'www.petshophuellitas.com';
    url.port = '';
    return applySecurityHeaders(NextResponse.redirect(url, 308));
  }

  // CSRF protection for state-changing API routes
  // Allows same-origin requests (Origin matches) or requests with X-Requested-With header
  if (
    pathname.startsWith('/api/') &&
    !pathname.startsWith('/api/payments/webhook') &&
    ['POST', 'PUT', 'PATCH', 'DELETE'].includes(request.method)
  ) {
    const origin = request.headers.get('origin');
    const siteUrl = process.env.NEXT_PUBLIC_SITE_URL ?? 'http://localhost:3000';
    const sameOrigin = origin && (
      origin === siteUrl ||
      origin === 'http://localhost:3000' ||
      (siteUrl.startsWith('https://') && origin === siteUrl.replace('https://', 'http://'))
    );
    if (!sameOrigin) {
      const requestedWith = request.headers.get('x-requested-with')?.toLowerCase();
      if (requestedWith !== 'xmlhttprequest') {
        return NextResponse.json({ error: 'CSRF validation failed' }, { status: 403 });
      }
    }
  }

  if (pathname === '/productos') {
    const categoria = searchParams.get('categoria');
    const q = searchParams.get('q');
    if (categoria && isValidCategorySlug(categoria) && !q) {
      const url = request.nextUrl.clone();
      url.pathname = `/categoria/${categoria}`;
      url.search = '';
      return NextResponse.redirect(url, 308);
    }
  }

  // Solo las rutas que usan sesión/cookies necesitan pasar por Supabase.
  // El resto de las páginas sale directo para no agregarles latencia.
  const needsSupabase =
    pathname.startsWith('/admin') ||
    pathname.startsWith('/perfil') ||
    pathname.startsWith('/api') ||
    pathname === '/productos' ||
    pathname === '/mascotas/nuevo';
  if (!needsSupabase) {
    return NextResponse.next();
  }

  let supabaseResponse = NextResponse.next({ request });

  const supabase = createServerClient(
    process.env.NEXT_PUBLIC_SUPABASE_URL!,
    process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!,
    {
      cookieOptions: authCookieOptions,
      cookies: {
        getAll() {
          return request.cookies.getAll();
        },
        setAll(cookiesToSet) {
          cookiesToSet.forEach(({ name, value }) =>
            request.cookies.set(name, value)
          );
          supabaseResponse = NextResponse.next({ request });
          cookiesToSet.forEach(({ name, value, options }) =>
            supabaseResponse.cookies.set(name, value, options)
          );
        },
      },
    }
  );

  const {
    data: { user },
    error: authError,
  } = await supabase.auth.getUser();

  // Si el refresh token no es válido, limpiar la sesión para evitar el error en logs
  if (authError?.status === 400 || authError?.message?.includes('Refresh Token Not Found')) {
    await supabase.auth.signOut();
    return supabaseResponse;
  }

  // Protect admin routes
  if (request.nextUrl.pathname.startsWith('/admin')) {
    if (!user) {
      return NextResponse.redirect(new URL('/login', request.url));
    }
    // Check admin role
    const { data: profile } = await supabase
      .from('profiles')
      .select('rol')
      .eq('id', user.id)
      .single();

    if (!profile || profile.rol !== 'admin') {
      return NextResponse.redirect(new URL('/', request.url));
    }
  }

  // Protect profile route
  if (request.nextUrl.pathname.startsWith('/perfil')) {
    if (!user) {
      return NextResponse.redirect(new URL('/login', request.url));
    }
  }

  // Protect pet creation route
  if (request.nextUrl.pathname === '/mascotas/nuevo') {
    if (!user) {
      return NextResponse.redirect(new URL('/login?redirect=/mascotas/nuevo', request.url));
    }
  }

  return supabaseResponse;
}

export const config = {
  matcher: ['/((?!_next/static|_next/image|favicon.ico).*)'],
};
