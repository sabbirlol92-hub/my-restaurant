'use client'
import { useEffect, useState } from 'react'
import { useLang } from '@/components/customer/lang-provider'

type InstallEvent = Event & { prompt: () => Promise<void> }
let saved: InstallEvent | null = null
// Listen as soon as this file loads, so an early browser event is not missed.
if (typeof window !== 'undefined') window.addEventListener('beforeinstallprompt', (e) => { e.preventDefault(); saved = e as InstallEvent })

export function InstallButton() {
  const { pick } = useLang()
  const [show, setShow] = useState(false)
  const [help, setHelp] = useState(false)
  useEffect(() => {
    setShow(!window.matchMedia('(display-mode: standalone)').matches)
    const done = () => setShow(false)
    window.addEventListener('appinstalled', done)
    return () => window.removeEventListener('appinstalled', done)
  }, [])
  if (!show) return <span />
  async function install() {
    if (!saved) return setHelp(!help)
    await saved.prompt()
    saved = null
  }
  const ios = /iphone|ipad|ipod/i.test(navigator.userAgent)
  return (
    <div className="relative">
      <button type="button" onClick={install} className="rounded-full bg-brand px-4 py-2 text-sm font-bold text-brand-foreground shadow">📲 {pick('Install app', 'অ্যাপ ইনস্টল')}</button>
      {help && <p role="status" className="absolute left-0 top-12 z-40 w-64 rounded-xl border bg-card p-3 text-sm shadow-xl">{ios
        ? pick('In Safari, tap Share, then “Add to Home Screen”.', 'Safari-তে Share বাটনে চাপুন, তারপর “Add to Home Screen”।')
        : pick('Open the browser menu (⋮) and tap “Install app” or “Add to Home screen”.', 'ব্রাউজারের ⋮ মেনু থেকে “Install app” বা “Add to Home screen” চাপুন।')}</p>}
    </div>
  )
}
