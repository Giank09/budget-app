// A donut (ring) chart drawn with SVG. Each slice is one category.
// Hover or tap a slice (or its row in the list) to see its amount in the middle.
import type { ReactNode } from 'react'

export interface Slice {
  key: string
  label: string
  value: number
  color: string
}

export default function Donut({ slices, active, onActive, size = 220, center }: {
  slices: Slice[]
  active: string | null
  onActive: (key: string | null) => void
  size?: number
  center: ReactNode
}) {
  const stroke = 30
  const r = (size - stroke) / 2 - 4
  const circumference = 2 * Math.PI * r
  const total = slices.reduce((s, x) => s + x.value, 0)
  const gap = slices.length > 1 ? 2 : 0 // small gap between slices so they're easy to tell apart

  // Where each slice starts around the ring (each one begins where the previous ended).
  const starts = slices.map((_, i) => slices.slice(0, i).reduce((sum, x) => sum + (x.value / total) * circumference, 0))

  return (
    <div className="relative" style={{ width: size, height: size }}>
      <svg width={size} height={size} className="-rotate-90" role="img" aria-label="Spending by category">
        <circle cx={size / 2} cy={size / 2} r={r} strokeWidth={stroke} className="fill-none stroke-slate-100 dark:stroke-slate-800" />
        {total > 0 &&
          slices.map((s, i) => {
            const length = (s.value / total) * circumference
            const dash = Math.max(0, length - gap)
            return (
              <circle
                key={s.key}
                cx={size / 2}
                cy={size / 2}
                r={r}
                fill="none"
                stroke={s.color}
                strokeWidth={active === s.key ? stroke + 8 : stroke}
                strokeDasharray={`${dash} ${circumference - dash}`}
                strokeDashoffset={-starts[i]}
                opacity={active && active !== s.key ? 0.35 : 1}
                className="cursor-pointer transition-all duration-200"
                onMouseEnter={() => onActive(s.key)}
                onMouseLeave={() => onActive(null)}
                onClick={() => onActive(active === s.key ? null : s.key)}
              />
            )
          })}
      </svg>
      <div className="pointer-events-none absolute inset-0 flex flex-col items-center justify-center px-8 text-center">{center}</div>
    </div>
  )
}
