// Small date helpers. Dates are stored as "YYYY-MM-DD" text in local time.

export function todayISO() {
  const d = new Date()
  return toISO(d)
}

export function toISO(d: Date) {
  const pad = (n: number) => String(n).padStart(2, '0')
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`
}

// "2026-12-16" -> "2026-12"
export function monthOf(iso: string) {
  return iso.slice(0, 7)
}

// "2026-12-16" -> "Today", "Yesterday", or "Mon, Dec 14"
export function friendlyDate(iso: string) {
  if (iso === todayISO()) return 'Today'
  const y = new Date()
  y.setDate(y.getDate() - 1)
  if (iso === toISO(y)) return 'Yesterday'
  const [yr, m, d] = iso.split('-').map(Number)
  const date = new Date(yr, m - 1, d)
  const sameYear = yr === new Date().getFullYear()
  return date.toLocaleDateString(undefined, { weekday: 'short', month: 'short', day: 'numeric', year: sameYear ? undefined : 'numeric' })
}

// "2026-12" -> "December 2026"
export function monthLabel(month: string) {
  const [yr, m] = month.split('-').map(Number)
  return new Date(yr, m - 1, 1).toLocaleDateString(undefined, { month: 'long', year: 'numeric' })
}
