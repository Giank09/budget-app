// Opens when you tap a category on the Budget tab:
// shows its budget bar and the transactions in that category for the month.
import { useLiveQuery } from 'dexie-react-hooks'
import { useState } from 'react'
import { Link, useNavigate, useParams, useSearchParams } from 'react-router-dom'
import CategorySheet from '../components/CategorySheet'
import { BackIcon } from '../components/Icons'
import TransactionRow from '../components/TransactionRow'
import { Card, MonthSwitcher, ProgressBar } from '../components/ui'
import { db } from '../db/db'
import { monthRange, progressColor } from '../lib/budget'
import { monthLabel, monthOf, todayISO } from '../lib/dates'
import { formatMoney } from '../lib/money'
import { useQuickAdd } from '../lib/quickAdd'
import { useSettings } from '../lib/useSettings'

export default function CategoryDetail() {
  const { id } = useParams()
  const [params, setParams] = useSearchParams()
  const navigate = useNavigate()
  const month = params.get('month') ?? monthOf(todayISO())
  const settings = useSettings()
  const openQuickAdd = useQuickAdd()
  const [editing, setEditing] = useState(false)

  const categoryId = Number(id)
  const category = useLiveQuery(() => db.categories.get(categoryId), [categoryId])
  const transactions = useLiveQuery(() => {
    const { start, end } = monthRange(month)
    return db.transactions
      .where('date').between(start, end, true, true)
      .filter((t) => t.categoryId === categoryId)
      .reverse().sortBy('date')
  }, [categoryId, month])

  if (!settings || !category || !transactions) return null
  const money = (c: number) => formatMoney(c, settings.currency)
  const spent = transactions.reduce((s, t) => s + (t.kind === 'expense' ? t.amount : 0), 0)

  return (
    <>
      <header className="mb-4 flex items-center gap-2">
        <Link to="/budget" aria-label="Back" className="-ml-2 rounded-full p-2 hover:bg-slate-200 dark:hover:bg-slate-800"><BackIcon /></Link>
        <span className="text-2xl">{category.icon}</span>
        <h1 className="flex-1 truncate text-[1.9rem] leading-tight font-bold">{category.name}</h1>
        <button onClick={() => setEditing(true)} className="rounded-xl bg-white px-3 py-1.5 text-sm font-semibold shadow-sm dark:bg-slate-900">Edit</button>
      </header>

      <div className="mb-4 flex justify-center">
        <MonthSwitcher month={month} label={monthLabel(month)} onChange={(m) => setParams({ month: m }, { replace: true })} />
      </div>

      <Card className="mb-4">
        <div className="mb-3 flex items-end justify-between">
          <div>
            <p className="text-sm text-slate-500 dark:text-slate-400">Spent this month</p>
            <p className="font-display text-3xl font-bold tabular-nums">{money(spent)}</p>
          </div>
          <p className="text-sm text-slate-500 dark:text-slate-400">
            {category.budget ? `Budget ${money(category.budget)}` : 'No budget set'}
          </p>
        </div>
        <ProgressBar value={spent} max={category.budget} color={progressColor(spent, category.budget)} />
      </Card>

      {transactions.length === 0 ? (
        <Card className="text-center text-slate-500 dark:text-slate-400">No transactions in {monthLabel(month)}.</Card>
      ) : (
        <div className="divide-y divide-slate-100 overflow-hidden rounded-3xl shadow-sm dark:divide-slate-800">
          {transactions.map((t) => (
            <TransactionRow key={t.id} tx={t} category={category} settings={settings} onEdit={() => openQuickAdd(t)} showDate />
          ))}
        </div>
      )}

      {editing && (
        <CategorySheet
          category={category}
          onClose={async () => {
            setEditing(false)
            // If it was deleted or hidden, go back to the Budget list.
            const still = await db.categories.get(categoryId)
            if (!still || still.archived) navigate('/budget')
          }}
        />
      )}
    </>
  )
}
