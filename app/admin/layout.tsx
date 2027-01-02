'use client'
import Link from 'next/link'
import { usePathname, useRouter } from 'next/navigation'
import { useEffect, useState } from 'react'
import { can, canOpen, homeFor } from '@/lib/rbac'
import { useRole } from '@/lib/use-role'
import { OfflineSync } from '@/components/offline-sync'
import { api } from '@/lib/api-client'

const groups: [string, string[][]][] = [
  ['🧾 Orders & Sales', [['/admin/cashier', 'Cashier'], ['/admin/takeaway', 'Takeaway'], ['/admin/waiter', 'Waiter'], ['/admin/orders', 'Orders'], ['/admin/online', 'Online Orders'], ['/kitchen', 'Kitchen']]],
  ['🍽️ Tables & Menu', [['/admin/floor', 'Floor & Tables'], ['/admin/tables', 'Table QR'], ['/admin/menu', 'Menu'], ['/admin/stock', 'Stock']]],
  ['📊 Accounts & Reports', [['/admin', 'Payments'], ['/admin/reports', 'Sales Report'], ['/admin/expenses', 'Expenses'], ['/admin/dayend', 'Day End'], ['/admin/history', 'History'], ['/admin/insights', 'Ratings & Time']]],
  ['⚙️ Settings', [['/admin/staff', 'Staff'], ['/admin/manage', 'Payment Methods'], ['/admin/theme', 'Theme & Colour'], ['/admin/settings', 'Settings'], ['/admin/storage', 'Storage']]],
]

const css = `
.sk{--brand:#9e3b20;--brand-foreground:#fff;--background:#fbf3ea;--card:#fff;--border:#f1dfcc;--foreground:#3a1c12;--muted-foreground:#8a6a58;min-height:100vh;background:#fbf3ea;color:#3a1c12}
.sk header{position:sticky;top:0;z-index:30;display:flex;flex-wrap:wrap;align-items:center;gap:.35rem;background:#9e3b20;color:#fff;padding:.7rem 1.25rem 1.1rem}
.sk header::after{content:"";position:absolute;left:0;right:0;bottom:0;height:8px;background:repeating-linear-gradient(90deg,#eaa33a 0 16px,#2f6b57 16px 32px,#9e3b20 32px 48px)}
.sk header nav{display:flex;flex-wrap:wrap;gap:.25rem;flex:1}
.sk header a,.sk header button,.sk header span{border-radius:.5rem;padding:.4rem .8rem;font-weight:600;font-size:.95rem}
.sk-menu{display:grid;grid-template-columns:repeat(auto-fill,minmax(9rem,1fr));gap:.6rem;padding:.9rem;background:#f3e3d0}
.sk-menu a{background:#fff;border:1px solid #e5d3c1;border-radius:.9rem;padding:1rem .5rem;text-align:center;font-weight:700}
.sk-menu a[aria-current]{background:#9e3b20;color:#fff}
.sk header button[aria-current],.sk header button[aria-expanded="true"],.sk header a[aria-current]{background:#fbf3ea;color:#9e3b20}
.sk header span{background:#ffffff26;border-radius:99px}
.sk main{max-width:52rem;margin:0 auto;padding:1.25rem}
.sk main.wide{max-width:90rem}
.sk main a[href^="/admin"]:not([href$="login"]){display:none}
.sk h1{font-size:1.7rem;font-weight:800;margin-bottom:1rem}
.sk input,.sk select,.sk textarea{background:#fff;border:1px solid #e5d3c1;border-radius:.6rem;padding:.55rem .8rem;max-width:100%}
.sk main .border{background:#fff;border-radius:1rem}
.sk progress{height:.7rem;accent-color:#9e3b20}
.sk main button[aria-pressed="true"]:not([class*="bg-green"]){background:#9e3b20;color:#fff}
@media (max-width:1024px){
.sk header{padding:.4rem .6rem .7rem;gap:.25rem}
.sk header>b{flex:1;font-size:1rem;margin:0}
.sk header nav{order:9;flex:0 0 100%;min-width:0;display:grid;grid-template-columns:1fr 1fr}
.sk header a,.sk header button,.sk header span{white-space:nowrap;padding:.35rem .6rem;font-size:.85rem}
.sk main{padding:.75rem}
}
@media (max-height:500px){.sk header{position:static}}
@media print{.sk header,.no-print{display:none!important}}
`

export default function AdminLayout({ children }: { children: React.ReactNode }) {
  const path = usePathname()
  const router = useRouter()
  const { role, error } = useRole()
  const login = path === '/admin/login'
  const [open, setOpen] = useState('')
  useEffect(() => setOpen(''), [path])
  const allowed = !!role && canOpen(role, path)
  useEffect(() => {
    document.querySelector('.sk nav [aria-current]')?.scrollIntoView({ block: 'nearest', inline: 'center' })
  }, [path, role])
  useEffect(() => {
    if (!login && role && !allowed) router.replace(homeFor(role))
  }, [login, role, allowed, router])
  if (login) return children
  return (
    <div className="sk">
      <style>{css}</style>
      <header>
        <b className="mr-3 text-xl">Shorshe Kitchen</b>
        <nav>{groups.map(([title, items]) => role && items.some(([h]) => canOpen(role, h)) && (
          <button key={title} type="button" aria-expanded={open === title} aria-current={items.some(([h]) => h === path) ? 'page' : undefined} onClick={() => setOpen(open === title ? '' : title)}>{title}</button>
        ))}</nav>
        {role && <span className="capitalize">👤 {role.toLowerCase()}</span>}
        {role && can(role, 'settings.manage') && <a href="/">View site</a>}
        <button onClick={() => api('/api/auth/logout', { body: {} }).then(() => window.caches?.delete('rq-v1')).finally(() => { location.href = '/admin/login' })}>Sign out</button>
      </header>
      {role && groups.filter(([title]) => title === open).map(([title, items]) => (
        <div key={title} className="sk-menu">{items.filter(([h]) => canOpen(role, h)).map(([href, label]) => <Link key={href} href={href} onClick={() => setOpen('')} aria-current={path === href ? 'page' : undefined}>{label}</Link>)}</div>
      ))}
      <OfflineSync />
      {allowed ? children : <p className="p-4">{error ? <>{error.message} <a className="underline" href="/admin/login">Sign in</a></> : 'Loading…'}</p>}
    </div>
  )
}
