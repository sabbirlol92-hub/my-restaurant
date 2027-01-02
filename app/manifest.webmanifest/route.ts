// Staff app: opens the staff login.
export function GET() {
  return Response.json({ name: 'Shorshe Kitchen', short_name: 'Shorshe', start_url: '/admin/login', display: 'standalone', background_color: '#fbf3ea', theme_color: '#9e3b20',
    icons: [192, 512].map((n) => ({ src: `/icon-${n}.png`, sizes: `${n}x${n}`, type: 'image/png' })) }, { headers: { 'Content-Type': 'application/manifest+json' } })
}
