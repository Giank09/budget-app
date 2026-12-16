// Monthly summary: where the money went (donut chart) and how it compares to last month.
import { useState } from 'react'
import { Link } from 'react-router-dom'
import Donut, { type Slice } from '../components/Donut'
import { BackIcon } from '../components/Icons'
import { Card, MonthSwitcher } from '../components/ui'
import { shiftMonth, useMonthBudget } from '../lib/budget'
import { monthLabel, monthOf, todayISO } from '../lib/dates'
import { formatMoney } from '../lib/money'
import { useSettings } from '../lib/useSettings'

const MAX_SLICES = 7 // smaller categories are grouped into "Other" so the chart stays readable

export default function Summary() {
  const settings = useSettings()
  const [month, setMonth] = useState(monthOf(todayISO()))
  const [active, setActive] = useState<string | null>(null)
  const current = useMonthBudget(month)
  const previous = useMonthBudget(shiftMonth(month, -1))

  if (!settings || !current || !previous) return null
  const money = (c: number) => formatMoney(c, settings.currency)

  // Categories with spending, biggest first.
  const spent = current.expenseCategories.filter((c) => c.spent > 0).sort((a, b) => b.spent - a.spent)
  const lastBy = new Map(previous.expenseCategories.map((c) => [c.id!, c.spent]))
  const shown = spent.slice(0, MAX_SLICES)
  const rest = spent.slice(MAX_SLICES)
  const slices: Slice[] = shown.map((c) => ({ key: String(c.id), label: `${c.icon} ${c.name}`, value: c.spent, color: c.color }))
  if (rest.length) slices.push({ key: 'other', label: `➕ ${rest.length} more`, value: rest.reduce((s, c) => s + c.spent, 0), color: '#94a3b8' })

  const total = current.totalSpent
  const lastTotal = previous.totalSpent
  const diff = total - lastTotal
  const activeSlice = slices.find((s) => s.key === active)

  return (
    <>
      <header className="mb-4 flex flex-wrap items-center gap-2">
        <Link to="/" aria-label="Back" className="-ml-2 rounded-full p-2 hover:bg-slate-200 dark:hover:bg-slate-800"><BackIcon /></Link>
        <h1 className="flex-1 text-[1.9rem] leading-tight font-bold">Monthly summary</h1>
        <MonthSwitcher month={month} label={monthLabel(month)} onChange={(m) => { setMonth(m); setActive(null) }} />
      </header>

      <div className="space-y-4">
        {/* Total vs last month */}
        <Card className="grid grid-cols-2 gap-4">
          <div>
            <p className="text-sm text-slate-500 dark:text-slate-400">Spent in {monthLabel(month).split(' ')[0]}</p>
            <p className="font-display text-2xl font-bold tabular-nums">{money(total)}</p>
          </div>
          <div>
            <p className="text-sm text-slate-500 dark:text-slate-400">vs. {monthLabel(shiftMonth(month, -1)).split(' ')[0]}</p>
            <p className="font-display text-2xl font-bold tabular-nums">{money(lastTotal)}</p>
            <p className={`text-sm font-semibold ${diff > 0 ? 'text-red-600 dark:text-red-400' : 'text-emerald-600 dark:text-emerald-400'}`}>
              {lastTotal === 0 ? '' : diff === 0 ? 'Same as last month' : `${diff > 0 ? '▲' : '▼'} ${money(Math.abs(diff))} ${diff > 0 ? 'more' : 'less'}`}
            </p>
          </div>
          {current.totalIncome > 0 && (
            <p className="col-span-2 text-sm text-slate-500 dark:text-slate-400">
              Income: <b className="text-emerald-600 dark:text-emerald-400">{money(current.totalIncome)}</b> · Left over: <b>{money(current.totalIncome - total)}</b>
            </p>
          )}
        </Card>

        {/* The donut and the list (the list doubles as the chart's legend and exact numbers) */}
        <Card className="flex flex-col items-center gap-6 md:flex-row md:items-start">
          {slices.length === 0 ? (
            <p className="w-full py-8 text-center text-slate-500 dark:text-slate-400">No spending in {monthLabel(month)}.</p>
          ) : (
            <>
              <Donut
                slices={slices}
                active={active}
                onActive={setActive}
                center={
                  activeSlice ? (
                    <>
                      <span className="text-sm">{activeSlice.label}</span>
                      <span className="font-display text-xl font-bold tabular-nums">{money(activeSlice.value)}</span>
                      <span className="text-xs text-slate-500 dark:text-slate-400">{Math.round((activeSlice.value / total) * 100)}% of spending</span>
                    </>
                  ) : (
                    <>
                      <span className="text-xs text-slate-500 dark:text-slate-400">Total</span>
                      <span className="font-display text-xl font-bold tabular-nums">{money(total)}</span>
                    </>
                  )
                }
              />
              <ul className="w-full flex-1 divide-y divide-slate-100 text-sm dark:divide-slate-800">
                {spent.map((c, i) => {
                  const last = lastBy.get(c.id!) ?? 0
                  const change = c.spent - last
                  const key = i < MAX_SLICES ? String(c.id) : 'other'
                  return (
                    <li
                      key={c.id}
                      className={`flex items-center gap-2 py-2 ${active === key ? 'font-semibold' : ''}`}
                      onMouseEnter={() => setActive(key)}
                      onMouseLeave={() => setActive(null)}
                    >
                      <span className="h-3 w-3 shrink-0 rounded-full" style={{ background: i < MAX_SLICES ? c.color : '#94a3b8' }} />
                      <span className="min-w-0 flex-1">
                        <span className="block truncate">{c.icon} {c.name}</span>
                        <span className="block text-xs font-normal text-slate-500 dark:text-slate-400">{Math.round((c.spent / total) * 100)}% of spending</span>
                      </span>
                      <span className="text-right font-semibold tabular-nums">{money(c.spent)}</span>
                      <span className={`w-20 shrink-0 text-right text-xs tabular-nums ${last > 0 && change > 0 ? 'text-red-600 dark:text-red-400' : last > 0 && change < 0 ? 'text-emerald-600 dark:text-emerald-400' : 'text-slate-400'}`}>
                        {last === 0 ? 'new' : change === 0 ? 'same' : `${change > 0 ? '▲' : '▼'} ${money(Math.abs(change))}`}
                      </span>
                    </li>
                  )
                })}
              </ul>
            </>
          )}
        </Card>
        <p className="text-center text-xs text-slate-400">▲ / ▼ compare each category with the whole of last month.</p>
      </div>
    </>
  )
}
