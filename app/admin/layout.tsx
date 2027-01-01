'use client'
import Link from 'next/link'
import { usePathname } from 'next/navigation'
import { api } from '@/lib/api-client'

const links = [['/admin/orders', '🧾', 'Orders'], ['/admin', '💳', 'Payments'], ['/admin/floor', '🛎️', 'Floor & Tables'], ['/admin/online', '📦', 'Online Orders'], ['/kitchen', '👨‍🍳', 'Kitchen'], ['/admin/tables', '🔳', 'Table QR'], ['/admin/menu', '🍽️', 'Menu'], ['/admin/staff', '👥', 'Staff'], ['/admin/manage', '⚙️', 'Payment Numbers'], ['/admin/storage', '💾', 'Storage']]

const css = `
.sk{--brand:#2e5c8a;--brand-foreground:#fff;--background:#eff0f3;--card:#fff;--border:#dbdde2;--foreground:#1d232c;display:flex;min-height:100vh;background:#eff0f3;color:#1d232c}
.sk aside{width:9.5rem;flex:none;background:#fff;border-right:1px solid #dbdde2;padding:1rem .6rem;display:flex;flex-direction:column;gap:.25rem;position:sticky;top:0;height:100vh;overflow-y:auto}
@media(min-width:768px){.sk aside{width:16rem}}
.sk aside a,.sk aside button{display:block;text-align:left;border-radius:.8rem;padding:.6rem .7rem;font-size:.9rem}
.sk aside a[aria-current]{background:#2e5c8a;color:#fff}
.sk .body{flex:1;min-width:0}
.sk main{max-width:52rem;margin:0;padding:1.25rem}
.sk main a[href^="/admin"]:not([href$="login"]){display:none}
.sk h1{font-size:1.7rem;font-weight:800;margin-bottom:1rem}
.sk input,.sk select,.sk textarea{background:#fff;border:1px solid #dbdde2;border-radius:.8rem;padding:.55rem .8rem;max-width:100%}
.sk main .border{background:#fff;border-radius:1rem}
.sk main p:has(>progress){background:#fff;border:1px solid #dbdde2;border-radius:1rem;padding:1rem;font-weight:600}
.sk progress{height:.7rem;accent-color:#2e5c8a;margin-top:.5rem}
.sk main button.bg-brand{border-radius:.8rem}
.sk main button[aria-pressed="true"]{background:#2e5c8a;color:#fff}
@media print{.sk aside,.no-print{display:none!important}}
`

export default function AdminLayout({ children }: { children: React.ReactNode }) {
  const path = usePathname()
  if (path === '/admin/login') return children
  return (
    <div className="sk">
      <style>{css}</style>
      <aside>
        <b className="px-2 text-lg">Shorshe Admin</b>
        {links.map(([href, icon, label]) => <Link key={href} href={href} aria-current={path === href ? 'page' : undefined}>{icon} {label}</Link>)}
        <a href="/" className="mt-auto">↗ View site</a>
        <button className="text-red-700" onClick={() => api('/api/auth/logout', { body: {} }).finally(() => { location.href = '/admin/login' })}>⇥ Sign out</button>
      </aside>
      <div className="body">{children}</div>
    </div>
  )
}
