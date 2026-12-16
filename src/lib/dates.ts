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
