// Small reusable building blocks so every screen looks the same.
import type { ReactNode } from 'react'

// A rounded white (or dark) card.
export function Card({ children, className = '' }: { children: ReactNode; className?: string }) {
  return (
    <div className={`rounded-3xl bg-white p-5 shadow-sm dark:bg-slate-900 ${className}`}>{children}</div>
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
