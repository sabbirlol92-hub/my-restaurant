'use client'
import { useRef, useState } from 'react'
import useSWR from 'swr'
import { fetcher } from '@/lib/api-client'
import { useLang } from '@/components/customer/lang-provider'

type Dish = { id: string; name: string; nameBn: string; description?: string; price: number; imageUrl: string | null }
type Brand = { restaurantName?: string; restaurantNameBn?: string; tagline?: string; taglineBn?: string }

// [background, deep shade, accent]
const themes = [['#0f6b5c', '#06342d', '#ffd166'], ['#b8332a', '#5a120e', '#ffe08a'], ['#e9a319', '#8a5200', '#3a1c00'], ['#6d2e77', '#31113a', '#ffc2e2'], ['#2d4a9e', '#111f4d', '#9ef0ff']]
const bits: [RegExp, string[]][] = [
  [/ilish|fish|মাছ|ইলিশ/i, ['🐟', '🌶️', '🍋', '🌿']],
  [/kacchi|tehari|biryani|rice/i, ['🌶️', '🧅', '🍚', '🌿']],
  [/chicken|roast|bhuna|beef|platter/i, ['🍗', '🌶️', '🧄', '🧅']],
  [/firni|borhani|drink|sweet/i, ['🥛', '🌿', '🥜', '🍯']],
]
const spots = ['left-[3%] top-[22%]', 'right-[4%] top-[18%]', 'left-[6%] bottom-[24%]', 'right-[5%] bottom-[28%]']
const css = `
@keyframes sc-float{50%{transform:translateY(-16px) rotate(18deg)}}
@keyframes sc-in{from{opacity:0;transform:rotate(-120deg) scale(.4)}}
@keyframes sc-up{from{opacity:0;transform:translateY(22px)}}
@keyframes sc-run{to{transform:translateX(-50%)}}
.sc-track::-webkit-scrollbar{display:none}
@media (prefers-reduced-motion:no-preference){
.sc-bit{animation:sc-float 4s ease-in-out infinite}
.sc-on .sc-dish{animation:sc-in .8s cubic-bezier(.2,1.3,.4,1)}
.sc-on .sc-text{animation:sc-up .6s ease-out both}
.sc-run{animation:sc-run 18s linear infinite}}`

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
  const theme = themes[active % themes.length]
  const add = (d: Dish) => { if (!isDemo) onAdd(d as T) }
  const go = (n: number) => track.current?.scrollTo({ left: ((n + list.length) % list.length) * track.current.clientWidth, behavior: 'smooth' })
  const label = (d: Dish) => isDemo ? pick('Demo', 'ডেমো') : `+ ${pick('Add', 'যোগ করুন')}${count(d.id) ? ` (${count(d.id)})` : ''}`

  return (
    <div className="-mx-4 mt-3">
      <style>{css}</style>
      <section aria-label="Featured dishes" className="relative overflow-hidden pb-4 text-white transition-colors duration-700" style={{ backgroundColor: theme[0], backgroundImage: `radial-gradient(circle at 50% 48%, rgba(255,255,255,.28), transparent 45%), linear-gradient(transparent 60%, ${theme[1]})` }}>
        <p className="px-5 pt-4 text-xl font-black">{name}</p>
        {line && <p className="px-5 text-xs opacity-80">{line}</p>}
        <div ref={track} className="sc-track flex snap-x snap-mandatory overflow-x-auto" style={{ scrollbarWidth: 'none' }} onScroll={(e) => setActive(Math.round(e.currentTarget.scrollLeft / e.currentTarget.clientWidth))}>
          {list.map((d, n) => (
            <article key={d.id} className={`relative w-full shrink-0 snap-center px-5 py-4 text-center ${n === active ? 'sc-on' : ''}`}>
              <h2 className="sc-text text-4xl font-black leading-tight drop-shadow-lg">{pick(d.name, d.nameBn)}</h2>
              <p className="sc-text mx-auto line-clamp-2 min-h-10 max-w-xs text-sm opacity-85">{d.description}</p>
              <div className="sc-dish mx-auto my-5 size-64 rounded-full border-4 border-white/40 p-2 shadow-2xl">
                <img src={d.imageUrl!} alt={d.name} loading={n < 2 ? 'eager' : 'lazy'} className="size-full rounded-full object-cover" />
              </div>
              {(bits.find(([r]) => r.test(d.name))?.[1] ?? ['🌶️', '🌿', '🍋', '🧅']).map((b, k) => (
                <span key={k} aria-hidden className={`sc-bit pointer-events-none absolute text-4xl drop-shadow-xl ${spots[k]}`} style={{ animationDelay: `${-k}s` }}>{b}</span>
              ))}
              <button type="button" onClick={() => add(d)} className="sc-text inline-flex items-center gap-4 rounded-full bg-white py-2 pl-5 pr-2 text-lg font-black text-black shadow-xl active:scale-95">
                {money(d.price)}<span className="rounded-full px-5 py-2 text-sm text-white" style={{ background: theme[1] }}>{label(d)}</span>
              </button>
            </article>
          ))}
        </div>
        <div className="flex items-center justify-center gap-2">
          <button type="button" aria-label="Previous dish" onClick={() => go(active - 1)} className="size-9 rounded-full bg-white/20 text-xl">‹</button>
          {list.map((d, n) => <button type="button" key={d.id} aria-label={d.name} onClick={() => go(n)} className="h-2 rounded-full transition-all" style={{ width: n === active ? 24 : 8, background: n === active ? theme[2] : 'rgba(255,255,255,.5)' }} />)}
          <button type="button" aria-label="Next dish" onClick={() => go(active + 1)} className="size-9 rounded-full bg-white/20 text-xl">›</button>
        </div>
      </section>

      <div aria-hidden className="overflow-hidden whitespace-nowrap py-3 text-2xl font-black transition-colors duration-700" style={{ background: theme[1], color: theme[2] }}>
        <div className="sc-run inline-block">{[0, 1].map((k) => <span key={k}>{list.map((d) => `${pick(d.name, d.nameBn)}  ✦  `).join('')}</span>)}</div>
      </div>

      <div className="grid grid-cols-2 gap-3 px-4 py-4">
        {list.map((d, n) => {
          const t = themes[n % themes.length]
          return (
            <button type="button" key={d.id} onClick={() => add(d)} className="rounded-3xl p-3 text-left text-white shadow-lg transition-transform active:scale-95" style={{ background: `linear-gradient(160deg, ${t[0]}, ${t[1]})` }}>
              <img src={d.imageUrl!} alt="" loading="lazy" className="mx-auto aspect-square w-4/5 rounded-full object-cover shadow-xl" />
              <span className="mt-2 block font-black leading-tight">{pick(d.name, d.nameBn)}</span>
              <span className="mt-1 flex justify-between text-sm"><b>{money(d.price)}</b><span style={{ color: t[2] }}>{label(d)}</span></span>
            </button>
          )
        })}
      </div>
    </div>
  )
}
