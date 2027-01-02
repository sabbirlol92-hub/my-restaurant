const esc = (s: string) => s.replace(/[&<>]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;' })[c]!)

/** Kitchen order ticket: what to cook, without prices. */
export function printKot(where: string, lines: { label: string; qty: number }[], note: string) {
  // A hidden frame is not blocked like a pop-up window.
  const frame = document.body.appendChild(document.createElement('iframe'))
  frame.style.cssText = 'position:fixed;width:0;height:0;border:0'
  const w = frame.contentWindow!
  setTimeout(() => frame.remove(), 60_000)
  w.document.write(`<!doctype html><meta charset="utf-8"><title>KOT</title><body style="font:15px monospace;width:72mm;margin:auto"><h2 style="text-align:center">KITCHEN</h2><b>${esc(where)}</b><br>${new Date().toLocaleString()}<hr>${lines.map((l) => `<p><b>${l.qty} x</b> ${esc(l.label)}</p>`).join('')}${note ? `<hr>Note: ${esc(note)}` : ''}`)
  w.document.close()
  w.focus()
  w.print()
}
