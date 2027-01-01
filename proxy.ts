import { NextResponse, type NextRequest } from 'next/server'

const DEVICE_COOKIE = 'rq_dev'
const STAFF_COOKIE = 'rq_staff'

function randomId() {
  const bytes = new Uint8Array(24)
  crypto.getRandomValues(bytes)
  return btoa(String.fromCharCode(...bytes)).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '')
}

export function proxy(request: NextRequest) {
  const { pathname } = request.nextUrl

  // Coarse gate only; every page and route handler re-verifies the session and role server-side.
  const isStaffArea = (pathname.startsWith('/admin') && pathname !== '/admin/login') || pathname.startsWith('/kitchen')
  if (isStaffArea && !request.cookies.get(STAFF_COOKIE)) {
    const url = request.nextUrl.clone()
    url.pathname = '/admin/login'
    url.search = `?next=${encodeURIComponent(pathname)}`
    return NextResponse.redirect(url)
  }

  if (!request.cookies.get(DEVICE_COOKIE)) {
    const id = randomId()
    const headers = new Headers(request.headers)
    const existing = headers.get('cookie')
    headers.set('cookie', `${existing ? `${existing}; ` : ''}${DEVICE_COOKIE}=${id}`)
    const res = NextResponse.next({ request: { headers } })
    res.cookies.set(DEVICE_COOKIE, id, {
      httpOnly: true,
      secure: true,
      sameSite: 'none',
      path: '/',
      maxAge: 60 * 60 * 24 * 365,
    })
    return res
  }
  return NextResponse.next()
}

export const config = {
  matcher: ['/((?!_next/static|_next/image|favicon.ico|menu/|.*\\.(?:png|jpg|jpeg|svg|webp|ico)$).*)'],
}
