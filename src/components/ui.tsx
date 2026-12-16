// Small reusable building blocks so every screen looks the same.
import type { ReactNode } from 'react'
import { shiftMonth } from '../lib/budget'

// A rounded white (or dark) card.
// Pass flush to remove the inner padding (for lists that run edge to edge).
export function Card({ children, className = '', flush }: { children: ReactNode; className?: string; flush?: boolean }) {
  return (
    <div className={`rounded-3xl bg-white shadow-sm dark:bg-slate-900 ${flush ? 'overflow-hidden' : 'p-5'} ${className}`}>{children}</div>
  )
}

// The title at the top of each screen, with an optional button on the right.
export function ScreenHeader({ title, right }: { title: string; right?: ReactNode }) {
  return (
    <header className="mb-4 flex items-center justify-between">
      <h1 className="text-2xl font-bold">{title}</h1>
      {right}
    </header>
  )
}

// A friendly note for screens that arrive in a later phase.
export function ComingSoon({ phase, what }: { phase: number; what: string }) {
  return (
    <Card className="text-center text-slate-500 dark:text-slate-400">
      <div className="mb-2 text-4xl">🚧</div>
      <p>
        {what} arrives in <b>Phase {phase}</b>.
      </p>
    </Card>
  )
}

// Standard classes for text boxes and buttons.
export const inputClass =
  'w-full rounded-2xl border border-slate-200 bg-white px-4 py-3 text-base outline-none focus:border-indigo-500 focus:ring-2 focus:ring-indigo-200 dark:border-slate-700 dark:bg-slate-800 dark:focus:ring-indigo-900'
export const primaryButton =
  'w-full rounded-2xl bg-indigo-600 px-4 py-3 font-semibold text-white active:scale-[0.98] disabled:opacity-40'

// A horizontal progress bar. "color" is a Tailwind background class like "bg-emerald-500".
export function ProgressBar({ value, max, color }: { value: number; max: number; color: string }) {
  const pct = max > 0 ? Math.min(100, (value / max) * 100) : value > 0 ? 100 : 0
  return (
    <div className="h-2.5 w-full overflow-hidden rounded-full bg-slate-100 dark:bg-slate-800">
      <div className={`h-full rounded-full transition-all duration-500 ${color}`} style={{ width: `${pct}%` }} />
    </div>
  )
}

// A round progress ring, used on Home. Children are shown in the middle.
export function Ring({ value, max, color, size = 180, children }: {
  value: number
  max: number
  color: string
  size?: number
  children?: ReactNode
}) {
  const stroke = 14
  const r = (size - stroke) / 2
  const circumference = 2 * Math.PI * r
  const pct = max > 0 ? Math.min(1, value / max) : 0
  return (
    <div className="relative" style={{ width: size, height: size }}>
      <svg width={size} height={size} className="-rotate-90">
        <circle cx={size / 2} cy={size / 2} r={r} strokeWidth={stroke} className="fill-none stroke-slate-100 dark:stroke-slate-800" />
        <circle
          cx={size / 2}
          cy={size / 2}
          r={r}
          strokeWidth={stroke}
          fill="none"
          stroke={color}
          strokeLinecap="round"
          strokeDasharray={circumference}
          strokeDashoffset={circumference * (1 - pct)}
          style={{ transition: 'stroke-dashoffset 0.6s ease' }}
        />
      </svg>
      <div className="absolute inset-0 flex flex-col items-center justify-center text-center">{children}</div>
    </div>
  )
}

// "< December 2026 >" switcher for screens that show one month at a time.
export function MonthSwitcher({ month, label, onChange }: { month: string; label: string; onChange: (m: string) => void }) {
  return (
    <div className="flex items-center gap-1 rounded-2xl bg-white p-1 shadow-sm dark:bg-slate-900">
      <button aria-label="Previous month" onClick={() => onChange(shiftMonth(month, -1))} className="rounded-xl px-3 py-1.5 hover:bg-slate-100 dark:hover:bg-slate-800">‹</button>
      <span className="min-w-28 text-center text-sm font-semibold">{label}</span>
      <button aria-label="Next month" onClick={() => onChange(shiftMonth(month, 1))} className="rounded-xl px-3 py-1.5 hover:bg-slate-100 dark:hover:bg-slate-800">›</button>
    </div>
  )
}
