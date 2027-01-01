'use client'
import { useState } from 'react'
import { api } from '@/lib/api-client'

export default function Login() {
  const [error, setError] = useState('')
  async function submit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault()
    try {
      const r = await api<{ home: string }>('/api/auth/login', { body: Object.fromEntries(new FormData(e.currentTarget)) })
      location.href = r.home === '/admin/orders' ? '/admin' : r.home
    } catch (x) { setError((x as Error).message) }
  }
  return (
    <form onSubmit={submit} className="mx-auto flex max-w-xs flex-col gap-3 p-6 pt-24">
      <h1 className="text-xl font-bold">Staff sign in</h1>
      <input name="email" required placeholder="Username or email" autoCapitalize="none" className="rounded border p-3" />
      <input name="password" type="password" required placeholder="Password" className="rounded border p-3" />
      <button className="rounded bg-brand p-3 text-brand-foreground">Sign in</button>
      <p role="alert">{error}</p>
    </form>
  )
}
