import Link from 'next/link'

export default function Page() {
  return (
    <main className="flex min-h-screen flex-col items-center justify-center gap-4 p-6 text-center">
      <h1 className="text-4xl font-bold">সর্ষে কিচেন</h1>
      <p className="text-muted-foreground">অর্ডার করতে আপনার টেবিলের QR কোডটি স্ক্যান করুন।<br />Scan the QR code on your table to order.</p>
      <div className="mt-6 flex w-full max-w-xs flex-col gap-3">
        <Link className="rounded-lg bg-brand p-3 font-bold text-brand-foreground" href="/admin">Admin panel</Link>
        <Link className="rounded-lg border p-3" href="/kitchen">Kitchen screen</Link>
        <Link className="rounded-lg border p-3" href="/admin/tables">Table QR codes</Link>
      </div>
    </main>
  )
}
