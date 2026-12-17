// Spending trends: how much you spent each month, for everything or one category,
// so you can see if groceries or eating out are creeping up.
import { useLiveQuery } from 'dexie-react-hooks'
import { useState } from 'react'
import { Link } from 'react-router-dom'
import { BackIcon } from '../components/Icons'
import { Card, Segmented } from '../components/ui'
import { db } from '../db/db'
import { monthRange, shiftMonth } from '../lib/budget'
import { monthOf, todayISO } from '../lib/dates'
import { formatMoney } from '../lib/money'
import { useSettings } from '../lib/useSettings'

type Span = '3' | '6' | '12'

const shortMonth = (m: string) => new Date(Number(m.slice(0, 4)), Number(m.slice(5)) - 1, 1).toLocaleDateString(undefined, { month: 'short' })
const longMonth = (m: string) => new Date(Number(m.slice(0, 4)), Number(m.slice(5)) - 1, 1).toLocaleDateString(undefined, { month: 'long', year: 'numeric' })

export default function Trends() {
  const settings = useSettings()
  const [span, setSpan] = useState<Span>('6')
  const [categoryId, setCategoryId] = useState<number | 'all'>('all')
  const [picked, setPicked] = useState<string | null>(null)
  const thisMonth = monthOf(todayISO())
  // The chosen number of full months before this one, plus this month so far.
  const months = Array.from({ length: Number(span) + 1 }, (_, i) => shiftMonth(thisMonth, i - Number(span)))

  const data = useLiveQuery(async () => {
    const [categories, transactions] = await Promise.all([
      db.categories.orderBy('order').toArray(),
      db.transactions.where('date').between(`${months[0]}-01`, monthRange(thisMonth).end, true, true).filter((t) => t.kind === 'expense').toArray(),
    ])
    // cents spent per category per month
    const byCat = new Map<number, Map<string, number>>()
    for (const t of transactions) {
      const m = byCat.get(t.categoryId) ?? new Map<string, number>()
      m.set(monthOf(t.date), (m.get(monthOf(t.date)) ?? 0) + t.amount)
      byCat.set(t.categoryId, m)
    }
    return { categories: categories.filter((c) => c.kind === 'expense'), byCat }
  }, [span, thisMonth])

  if (!settings || !data) return null
  const money = (c: number) => formatMoney(c, settings.currency)
  const moneyShort = (c: number) => new Intl.NumberFormat(undefined, { style: 'currency', currency: settings.currency, maximumFractionDigits: 0 }).format(c / 100)

  const totalsFor = (id: number | 'all') =>
    months.map((m) => (id === 'all' ? [...data.byCat.values()].reduce((s, cat) => s + (cat.get(m) ?? 0), 0) : (data.byCat.get(id)?.get(m) ?? 0)))

  const series = totalsFor(categoryId)
  const full = series.slice(0, -1) // finished months only
  const average = full.length ? Math.round(full.reduce((s, x) => s + x, 0) / full.length) : 0
  const max = Math.max(...series, average, 1)
  const chosen = data.categories.find((c) => c.id === categoryId)
  const shown = picked ?? thisMonth
  const shownValue = series[months.indexOf(shown)] ?? 0

  // Each category: its usual month (average of finished months) and how last month compares.
  const rows = data.categories
    .map((c) => {
      const s = totalsFor(c.id!)
      const finished = s.slice(0, -1)
      const last = finished.at(-1) ?? 0
      const before = finished.slice(0, -1)
      const usual = before.length ? before.reduce((a, b) => a + b, 0) / before.length : 0
      return { c, s, avg: finished.reduce((a, b) => a + b, 0) / Math.max(1, finished.length), last, usual, now: s.at(-1) ?? 0 }
    })
    .filter((r) => r.s.some((x) => x > 0))
    .sort((a, b) => b.avg - a.avg)

  return (
    <>
      <header className="mb-4 flex flex-wrap items-center gap-2">
        <Link to="/" aria-label="Back" className="-ml-2 rounded-full p-2 hover:bg-slate-200 dark:hover:bg-slate-800"><BackIcon /></Link>
        <h1 className="flex-1 text-[1.9rem] leading-tight font-bold">Spending trends</h1>
      </header>

      <div className="space-y-4">
        <div className="flex flex-wrap items-center gap-2">
          <Segmented value={span} onChange={(v) => { setSpan(v); setPicked(null) }} options={[{ value: '3', label: '3 months' }, { value: '6', label: '6 months' }, { value: '12', label: '1 year' }]} />
          <select
            aria-label="Category"
            className="min-w-0 flex-1 rounded-2xl border border-slate-200 bg-white px-3 py-2 text-sm dark:border-slate-700 dark:bg-slate-800"
            value={categoryId}
            onChange={(e) => setCategoryId(e.target.value === 'all' ? 'all' : Number(e.target.value))}
          >
            <option value="all">All spending</option>
            {data.categories.map((c) => <option key={c.id} value={c.id}>{c.icon} {c.name}</option>)}
          </select>
        </div>

        {/* The bar chart: one bar per month */}
        <Card>
          <div className="mb-4 flex items-end justify-between gap-3">
            <div>
              <p className="text-sm text-slate-500 dark:text-slate-400">{chosen ? `${chosen.icon} ${chosen.name}` : 'All spending'} · {longMonth(shown)}{shown === thisMonth ? ' so far' : ''}</p>
              <p className="font-display text-3xl font-bold tabular-nums">{money(shownValue)}</p>
            </div>
            {average > 0 && (
              <p className="text-right text-sm text-slate-500 dark:text-slate-400">
                Usual month<br /><b className="text-slate-900 tabular-nums dark:text-slate-100">{money(average)}</b>
              </p>
            )}
          </div>
          <div className="relative h-48" role="img" aria-label="Spending per month">
            {/* Dashed line at the average of the finished months */}
            {average > 0 && (
              <div className="pointer-events-none absolute inset-x-0 border-t-2 border-dashed border-slate-400/70 dark:border-slate-500" style={{ bottom: `${(average / max) * 100}%` }} />
            )}
            <div className="absolute inset-0 flex items-end gap-[2px]">
              {months.map((m, i) => {
                const v = series[i]
                const current = m === thisMonth
                const active = m === shown
                return (
                  <button
                    key={m}
                    onClick={() => setPicked(m)}
                    onMouseEnter={() => setPicked(m)}
                    aria-label={`${longMonth(m)}: ${money(v)}`}
                    className="flex h-full min-w-0 flex-1 flex-col items-center justify-end"
                  >
                    {active && <span className="mb-1 text-[11px] font-semibold whitespace-nowrap tabular-nums">{moneyShort(v)}</span>}
                    <span
                      className={`w-full max-w-12 rounded-t-[4px] transition-all duration-300 ${current ? 'bar-hatch bg-honey' : 'bg-teal'} ${active ? '' : 'opacity-70'}`}
                      style={{ height: `${Math.max(v > 0 ? 2 : 0, (v / max) * 100)}%` }}
                    />
                  </button>
                )
              })}
            </div>
          </div>
          <div className="mt-2 flex gap-[2px] border-t border-slate-200 pt-1.5 dark:border-slate-700">
            {months.map((m) => (
              <span key={m} className={`min-w-0 flex-1 truncate text-center text-[11px] ${m === shown ? 'font-semibold' : 'text-slate-500 dark:text-slate-400'}`}>
                {Number(span) > 6 ? shortMonth(m).slice(0, 1) : shortMonth(m)}
              </span>
            ))}
          </div>
          <p className="mt-3 text-xs text-slate-500 dark:text-slate-400">
            Tap a bar to see that month. The striped bar is this month so far; the dashed line is your usual month (the average of the finished months).
          </p>
        </Card>

        {/* Every category: is it creeping up? */}
        <Card flush>
          <div className="px-5 pt-5 pb-1">
            <h2 className="font-semibold">By category</h2>
            <p className="text-xs text-slate-500 dark:text-slate-400">Last month compared with the months before it. Tap one to chart it.</p>
          </div>
          {rows.length === 0 ? (
            <p className="px-5 pb-5 text-sm text-slate-500 dark:text-slate-400">No spending in these months yet.</p>
          ) : (
            <ul className="divide-y divide-slate-100 dark:divide-slate-800">
              {rows.map(({ c, s, avg, last, usual, now }) => {
                const pct = usual > 0 ? Math.round(((last - usual) / usual) * 100) : null
                const up = pct !== null && pct >= 10
                const down = pct !== null && pct <= -10
                const top = Math.max(...s, 1)
                return (
                  <li key={c.id}>
                    <button onClick={() => { setCategoryId(c.id!); window.scrollTo({ top: 0, behavior: 'smooth' }) }} className={`flex w-full items-center gap-3 px-5 py-3 text-left ${categoryId === c.id ? 'bg-slate-50 dark:bg-slate-800/60' : ''}`}>
                      <span className="grid h-10 w-10 shrink-0 place-items-center rounded-2xl text-xl" style={{ background: c.color + '22' }}>{c.icon}</span>
                      <span className="min-w-0 flex-1">
                        <span className="block truncate font-medium">{c.name}</span>
                        <span className="block text-xs text-slate-500 tabular-nums dark:text-slate-400">
                          Usually {money(Math.round(avg))} · this month {money(now)}
                        </span>
                      </span>
                      {/* Mini chart of the same months */}
                      <span aria-hidden className="flex h-7 w-16 shrink-0 items-end gap-px">
                        {s.map((v, i) => (
                          <span key={i} className={`flex-1 rounded-t-[2px] ${i === s.length - 1 ? 'bg-honey' : 'bg-teal/70'}`} style={{ height: `${Math.max(v > 0 ? 8 : 0, (v / top) * 100)}%` }} />
                        ))}
                      </span>
                      <span className={`w-14 shrink-0 text-right text-xs font-semibold tabular-nums ${up ? 'text-red-600 dark:text-red-400' : down ? 'text-emerald-600 dark:text-emerald-400' : 'text-slate-400'}`}>
                        {pct === null ? (last > 0 ? 'new' : '–') : up ? `▲ ${pct}%` : down ? `▼ ${Math.abs(pct)}%` : 'steady'}
                      </span>
                    </button>
                  </li>
                )
              })}
            </ul>
          )}
        </Card>
        <p className="text-center text-xs text-slate-400">▲ means last month was at least 10% higher than usual, ▼ at least 10% lower.</p>
      </div>
    </>
  )
}
