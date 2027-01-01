const esc = (s: string) => s.replace(/[&<>]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;' })[c]!)

/** Kitchen order ticket: what to cook, without prices. */
export function printKot(where: string, lines: { label: string; qty: number }[], note: string) {
  const w = window.open('', '', 'width=360,height=640')
  if (!w) return alert('Please allow pop-ups to print')
  w.document.write(`<!doctype html><meta charset="utf-8"><title>KOT</title><body style="font:15px monospace;width:72mm;margin:auto"><h2 style="text-align:center">KITCHEN</h2><b>${esc(where)}</b><br>${new Date().toLocaleString()}<hr>${lines.map((l) => `<p><b>${l.qty} x</b> ${esc(l.label)}</p>`).join('')}${note ? `<hr>Note: ${esc(note)}` : ''}`)
  w.document.close()
  w.focus()
  w.print()
}
