// Budget tab: every expense category with a progress bar for the chosen month.
// Bars are green, turn yellow at 80% of the budget, and red when over.
import { useState } from 'react'
import { Link } from 'react-router-dom'
import CategorySheet from '../components/CategorySheet'
import { Card, MonthSwitcher, ProgressBar, ScreenHeader } from '../components/ui'
import { progressColor, useMonthBudget } from '../lib/budget'
import { monthLabel, monthOf, todayISO } from '../lib/dates'
import { formatMoney } from '../lib/money'
import { useSettings } from '../lib/useSettings'

export default function Budget() {
  const settings = useSettings()
  const [month, setMonth] = useState(monthOf(todayISO()))
  const [adding, setAdding] = useState(false)
  const data = useMonthBudget(month)

  if (!settings || !data) return null
  const money = (c: number) => formatMoney(c, settings.currency)
  const { expenseCategories, totalSpent, totalBudget } = data
  const left = totalBudget - totalSpent

  return (
    <>
      <ScreenHeader title="Budget" right={<MonthSwitcher month={month} label={monthLabel(month)} onChange={setMonth} />} />

      {/* Totals for the month */}
      <Card className="mb-4">
        <div className="mb-3 flex items-end justify-between">
          <div>
            <p className="text-sm text-slate-500 dark:text-slate-400">Spent of {money(totalBudget)}</p>
            <p className="font-display text-3xl font-bold tabular-nums">{money(totalSpent)}</p>
          </div>
          <p className={`text-right text-sm font-semibold ${left < 0 ? 'text-red-600 dark:text-red-400' : 'text-emerald-600 dark:text-emerald-400'}`}>
            {left < 0 ? `${money(-left)} over` : `${money(left)} left`}
          </p>
        </div>
        <ProgressBar value={totalSpent} max={totalBudget} color={progressColor(totalSpent, totalBudget)} />
      </Card>

      {/* One row per category. Tap to see its transactions. */}
      <Card flush className="divide-y divide-slate-100 dark:divide-slate-800">
        {expenseCategories.map((c) => (
          <Link key={c.id} to={`/budget/${c.id}?month=${month}`} className="block px-5 py-4 hover:bg-slate-50 dark:hover:bg-slate-800/50">
            <div className="mb-2 flex items-center gap-3">
              <span className="grid h-10 w-10 shrink-0 place-items-center rounded-2xl text-xl" style={{ background: c.color + '22' }}>{c.icon}</span>
              <span className="flex-1 font-medium">{c.name}</span>
              <span className="text-right text-sm tabular-nums">
                <b>{money(c.spent)}</b>
                <span className="text-slate-500 dark:text-slate-400"> / {c.budget ? money(c.budget) : 'no budget'}</span>
              </span>
            </div>
            <ProgressBar value={c.spent} max={c.budget} color={progressColor(c.spent, c.budget)} />
            {c.budget > 0 && c.spent > c.budget && (
              <p className="mt-1 text-xs font-medium text-red-600 dark:text-red-400">{money(c.spent - c.budget)} over budget</p>
            )}
          </Link>
        ))}
      </Card>

      <button onClick={() => setAdding(true)} className="mt-4 w-full rounded-2xl border-2 border-dashed border-slate-300 py-3 font-semibold text-slate-500 dark:border-slate-700 dark:text-slate-400">
        + New category
      </button>

      {adding && <CategorySheet onClose={() => setAdding(false)} />}
    </>
  )
}
