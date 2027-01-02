'use client'
import { useEffect, useRef, useState } from 'react'
import useSWR from 'swr'
import { fetcher } from '@/lib/api-client'
import { themeStyle } from '@/lib/theme-style'
import type { Theme } from '@/lib/settings'
import { useLang } from '@/components/customer/lang-provider'

type Dish = { id: string; name: string; nameBn: string; description?: string; price: number; imageUrl: string | null; toppingImages?: string[] }
type Brand = { restaurantName?: string; restaurantNameBn?: string; tagline?: string; taglineBn?: string; theme?: Theme & { custom?: boolean } }

// [background, deep shade, accent]
const themes = [['#0f6b5c', '#06342d', '#ffd166'], ['#b8332a', '#5a120e', '#ffe08a'], ['#e9a319', '#8a5200', '#3a1c00'], ['#6d2e77', '#31113a', '#ffc2e2'], ['#2d4a9e', '#111f4d', '#9ef0ff']]
const bits: [RegExp, string[]][] = [
  [/ilish|fish|মাছ|ইলিশ/i, ['🐟', '🌶️', '🍋', '🌿']],
  [/kacchi|tehari|biryani|rice/i, ['🌶️', '🧅', '🍚', '🌿']],
  [/chicken|roast|bhuna|beef|platter/i, ['🍗', '🌶️', '🧄', '🧅']],
  [/firni|borhani|drink|sweet/i, ['🥛', '🌿', '🥜', '🍯']],
]
const spots = ['left-0 top-[12%] text-5xl', 'right-0 top-[6%] text-4xl', 'left-[4%] bottom-[10%] text-4xl', 'right-[2%] bottom-[16%] text-6xl', 'left-[42%] top-0 text-2xl blur-[1px]', 'left-[30%] bottom-0 text-3xl blur-[1px]']
// Each demo burger has its own colour; other dishes take turns.
const burgers: Record<string, string[]> = { green: ['#3f8f29', '#123d0c', '#e4ff8a'], smoke: ['#c75a12', '#4d1c03', '#ffd27a'], chili: ['#c9142f', '#52030f', '#ffd0d6'], cheese: ['#e09b00', '#6b3d00', '#fff1b8'], berry: ['#74238a', '#2a0836', '#f3b8ff'], night: ['#3b3733', '#0d0c0b', '#f2dfae'] }
const themeOf = (d: { imageUrl: string | null }, n: number) => burgers[d.imageUrl?.match(/burger-(\w+)\.svg/)?.[1] ?? ''] ?? themes[n % themes.length]
const css = `
@keyframes sc-float{50%{transform:translateY(-16px) rotate(18deg)}}
@keyframes sc-in{from{opacity:0;transform:rotate(-120deg) scale(.4)}}
@keyframes sc-up{from{opacity:0;transform:translateY(22px)}}
@keyframes sc-run{to{transform:translateX(-50%)}}
.sc-track::-webkit-scrollbar{display:none}
body{overflow-x:clip}
.sc-card{transition:transform .3s}
.sc-card:hover{transform:perspective(700px) rotateX(6deg) translateY(-8px) scale(1.03)}
@media (prefers-reduced-motion:no-preference){
.sc-bit{animation:sc-float 4s ease-in-out infinite}
.sc-on .sc-dish{animation:sc-in .8s cubic-bezier(.2,1.3,.4,1)}
.sc-on .sc-text{animation:sc-up .6s ease-out both}
.sc-run{animation:sc-run 24s linear infinite}
.sc-hover{animation:sc-bob 5s ease-in-out infinite}
.sc-ring{animation:sc-spin 30s linear infinite}}
@keyframes sc-bob{50%{transform:translateY(-14px) rotate(-2deg)}}
@keyframes sc-spin{to{transform:rotate(360deg)}}`

// Shown only while the menu has no photos, so the design can be previewed.
const demo: Dish[] = [
  ['kacchi', 'Kacchi Biryani', 'কাচ্চি বিরিয়ানি', 320],
  ['shorshe-ilish', 'Shorshe Ilish', 'সর্ষে ইলিশ', 450],
  ['chicken-roast', 'Chicken Roast', 'চিকেন রোস্ট', 180],
  ['kala-bhuna', 'Kala Bhuna', 'কালা ভুনা', 350],
  ['firni', 'Firni', 'ফিরনি', 80],
].map(([file, name, nameBn, taka]) => ({ id: `demo-${file}`, name: String(name), nameBn: String(nameBn), price: Number(taka) * 100, imageUrl: `/menu/${file}.png` }))

export function Showcase<T extends Dish>({ dishes, count, onAdd }: { dishes: T[]; count: (id: string) => number; onAdd: (dish: T) => void }) {
  const { pick, money } = useLang()
  const { data: brand } = useSWR<Brand>('/api/settings', fetcher)
  const [active, setActive] = useState(0)
  const track = useRef<HTMLDivElement>(null)
  const isDemo = !dishes.length
  const list: Dish[] = isDemo ? demo : dishes
  const name = pick(brand?.restaurantName ?? '', brand?.restaurantNameBn ?? '')
  const line = pick(brand?.tagline ?? '', brand?.taglineBn ?? '')
  const custom = brand?.theme?.custom ? brand.theme : undefined
  // Colours chosen in Admin > Theme apply to the whole customer page.
  useEffect(() => {
    if (!custom) return
    const root = document.documentElement.style
    const vars = Object.entries(themeStyle(custom)).filter(([k]) => k.startsWith('--'))
    vars.forEach(([k, v]) => root.setProperty(k, String(v)))
    return () => vars.forEach(([k]) => root.removeProperty(k))
  }, [custom])
  const theme = themeOf(list[Math.min(active, list.length - 1)], active)
  const add = (d: Dish) => { if (!isDemo) onAdd(d as T) }
  const go = (n: number) => track.current?.scrollTo({ left: ((n + list.length) % list.length) * track.current.clientWidth, behavior: 'smooth' })
  const label = (d: Dish) => isDemo ? pick('Demo', 'ডেমো') : `+ ${pick('Add', 'যোগ করুন')}${count(d.id) ? ` (${count(d.id)})` : ''}`

  const dish = list[Math.min(active, list.length - 1)]
  const toppings = (d: Dish) => (/burger/i.test(d.name) ? ['🍅', '🧀', '🥬', '🧅', '🌶️', '🥒'] : bits.find(([r]) => r.test(d.name))?.[1] ?? ['🌶️', '🌿', '🍋', '🧅'])
  // Uploaded ingredient pictures replace the emoji. Fewer than six are repeated around the dish.
  const bitsFor = (d: Dish) => {
    const pics = d.toppingImages ?? []
    if (!pics.length) return toppings(d).map((b) => <>{b}</>)
    return spots.map((_, k) => <img src={pics[k % pics.length]} alt="" loading="lazy" className="size-[1.9em] object-contain" />)
  }
  const tilt = (e: React.PointerEvent<HTMLElement>) => {
    const r = e.currentTarget.getBoundingClientRect()
    e.currentTarget.style.setProperty('--ry', `${((e.clientX - r.left) / r.width - 0.5) * 24}deg`)
    e.currentTarget.style.setProperty('--rx', `${(0.5 - (e.clientY - r.top) / r.height) * 16}deg`)
  }

  return (
    <div className="mt-3" style={{ width: '100vw', marginLeft: 'calc(50% - 50vw)' }}>
      <style>{css}</style>
      <section aria-label="Featured dishes" onPointerMove={tilt} className="relative overflow-hidden text-white transition-colors duration-700" style={{ backgroundColor: theme[0], backgroundImage: `radial-gradient(circle at 60% 45%, rgba(255,255,255,.3), transparent 50%), linear-gradient(transparent 55%, ${theme[1]})` }}>
        <div className="flex items-center justify-between px-5 pt-4 md:px-16">
          <p className="text-xl font-black md:text-3xl">{name}</p>
          <p className="text-sm opacity-80">{line}</p>
        </div>
        <div ref={track} className="sc-track flex snap-x snap-mandatory overflow-x-auto" style={{ scrollbarWidth: 'none' }} onScroll={(e) => setActive(Math.round(e.currentTarget.scrollLeft / e.currentTarget.clientWidth))}>
          {list.map((d, n) => (
            <article key={d.id} className={`relative w-full shrink-0 snap-center overflow-hidden ${n === active ? 'sc-on' : ''}`}>
              <p aria-hidden className="pointer-events-none absolute inset-x-0 top-6 select-none whitespace-nowrap text-center text-[22vw] font-black uppercase leading-none opacity-10">{pick(d.name, d.nameBn).split(' ')[0]}</p>
              <div className="relative mx-auto grid max-w-7xl items-center gap-2 px-6 py-6 text-center md:min-h-[34rem] md:grid-cols-2 md:px-16 md:text-left">
                <div className="order-2 md:order-1">
                  <h2 className="sc-text text-4xl font-black leading-none drop-shadow-lg md:text-7xl">{pick(d.name, d.nameBn)}</h2>
                  <p className="sc-text mt-3 text-sm opacity-90 md:text-xl">{d.description}</p>
                  <button type="button" onClick={() => add(d)} className="sc-text mt-5 inline-flex items-center gap-4 rounded-full bg-white py-2 pl-6 pr-2 text-xl font-black text-black shadow-2xl active:scale-95">
                    {money(d.price)}<span className="rounded-full px-6 py-3 text-sm text-white" style={{ background: theme[1] }}>{label(d)}</span>
                  </button>
                </div>
                <div className="relative order-1 mx-auto aspect-square w-full max-w-xs md:order-2 md:max-w-lg" style={{ perspective: 900 }}>
                  <div className="sc-ring absolute inset-4 rounded-full border-2 border-dashed border-white/40" />
                  <div className="size-full transition-transform duration-200" style={{ transform: 'rotateX(var(--rx,0deg)) rotateY(var(--ry,0deg))' }}>
                    <div className="sc-dish size-full">
                      <img src={d.imageUrl!} alt={d.name} loading={n < 2 ? 'eager' : 'lazy'} className={`sc-hover size-full drop-shadow-2xl ${d.imageUrl!.endsWith('.svg') ? 'object-contain' : 'rounded-full object-cover p-8'}`} />
                    </div>
                  </div>
                  {bitsFor(d).map((b, k) => (
                    <span key={k} aria-hidden className={`sc-bit pointer-events-none absolute drop-shadow-2xl ${spots[k]}`} style={{ animationDelay: `${-k * 0.7}s` }}>{b}</span>
                  ))}
                </div>
              </div>
            </article>
          ))}
        </div>
        <div className="flex items-center justify-center gap-3 pb-5">
          <button type="button" aria-label="Previous dish" onClick={() => go(active - 1)} className="size-11 shrink-0 rounded-full bg-white/20 text-2xl">‹</button>
          <div className="flex gap-2 overflow-x-auto p-1">
            {list.map((d, n) => <button type="button" key={d.id} aria-label={d.name} onClick={() => go(n)} className="size-12 shrink-0 rounded-full bg-white/20 p-1 transition-transform md:size-16" style={{ outline: n === active ? '3px solid #fff' : 'none', transform: n === active ? 'scale(1.1)' : 'none' }}><img src={d.imageUrl!} alt="" className="size-full rounded-full object-contain" /></button>)}
          </div>
          <button type="button" aria-label="Next dish" onClick={() => go(active + 1)} className="size-11 shrink-0 rounded-full bg-white/20 text-2xl">›</button>
        </div>
      </section>

      <div aria-hidden className="overflow-hidden whitespace-nowrap py-4 text-3xl font-black uppercase" style={{ background: theme[1], color: theme[2] }}>
        <div className="sc-run inline-block">{[0, 1].map((k) => <span key={k}>{list.map((d) => `${pick(d.name, d.nameBn)}  ✦  `).join('')}</span>)}</div>
      </div>

      <div className="mx-auto max-w-7xl px-4 py-8 md:px-16">
        <h2 className="mb-4 text-4xl font-black uppercase md:text-6xl">Our menu</h2>
        <div className="grid grid-cols-2 gap-4 md:grid-cols-3">
          {list.map((d, n) => {
            const t = themeOf(d, n)
            return (
              <button type="button" key={d.id} onClick={() => add(d)} className="sc-card rounded-3xl p-4 text-left text-white shadow-xl" style={{ background: `linear-gradient(160deg, ${t[0]}, ${t[1]})` }}>
                <img src={d.imageUrl!} alt="" loading="lazy" className="mx-auto aspect-square w-4/5 object-contain drop-shadow-2xl" />
                <span className="mt-2 block text-lg font-black leading-tight md:text-2xl">{pick(d.name, d.nameBn)}</span>
                <span className="mt-2 flex flex-wrap justify-between gap-1"><b>{money(d.price)}</b><span style={{ color: t[2] }}>{label(d)}</span></span>
              </button>
            )
          })}
        </div>
        <h2 className="mb-4 mt-10 text-3xl font-black uppercase md:text-5xl">What goes inside</h2>
        <div className="grid grid-cols-3 gap-3 md:grid-cols-6">
          {(dish.toppingImages?.length ? dish.toppingImages.map((src) => <img src={src} alt="" className="mx-auto size-20 object-contain drop-shadow-xl" />) : toppings(dish).map((b) => <>{b}</>)).map((b, k) => <div key={k} className="sc-card rounded-2xl py-6 text-center text-5xl shadow-lg" style={{ background: themes[k % themes.length][0] }}>{b}</div>)}
        </div>
      </div>
    </div>
  )
}
