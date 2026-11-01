import { NextResponse } from 'next/server';
import type { NextRequest } from 'next/server';

export function middleware(request: NextRequest) {
  const token = request.cookies.get('rendrift_token')?.value;
  const { pathname } = request.nextUrl;

  // Convenient URL Aliases
  if (pathname === '/signin') {
    return NextResponse.redirect(new URL('/login', request.url));
  }
  if (pathname === '/signup') {
    return NextResponse.redirect(new URL('/register', request.url));
  }

  // Protected creator routes
  const isProtectedRoute = pathname.startsWith('/studio');
  // Auth pages
  const isAuthRoute = pathname === '/login' || pathname === '/register';

  if (isProtectedRoute && !token) {
    const loginUrl = new URL('/login', request.url);
    loginUrl.searchParams.set('redirect', pathname);
    return NextResponse.redirect(loginUrl);
  }

  if (isAuthRoute && token) {
    return NextResponse.redirect(new URL('/explore', request.url));
  }

  return NextResponse.next();
}

export const config = {
  matcher: ['/studio/:path*', '/login', '/register', '/signin', '/signup'],
};
