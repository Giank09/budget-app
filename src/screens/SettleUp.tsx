// Settle up: who owes whom from shared expenses, with a "Mark as settled" button.
// Also shows this month's spending split by person.
import { Link } from 'react-router-dom'
import { BackIcon } from '../components/Icons'
import TransactionRow from '../components/TransactionRow'
import { Card } from '../components/ui'
import { db } from '../db/db'
import { useMonthBudget } from '../lib/budget'
import { friendlyDate, monthLabel, monthOf, todayISO } from '../lib/dates'
import { formatMoney } from '../lib/money'
import { useQuickAdd } from '../lib/quickAdd'
import { markSettled, useSettleUp } from '../lib/settle'
import { useSettings } from '../lib/useSettings'

export default function SettleUp() {
  const settings = useSettings()
  const settle = useSettleUp()
  const month = monthOf(todayISO())
  const monthData = useMonthBudget(month)
  const openQuickAdd = useQuickAdd()

  if (!settings || !settle || !monthData) return null
  const money = (c: number) => formatMoney(c, settings.currency)
  const names = { A: settings.personA, B: settings.personB }
  const { balance, settlements, owedSince } = settle
  const debtor = balance > 0 ? names.B : names.A
  const creditor = balance > 0 ? names.A : names.B
  const categoryById = new Map(monthData.categories.map((c) => [c.id!, c]))

  // This month's expenses, split by person.
  const expenses = monthData.transactions.filter((t) => t.kind === 'expense')
  const shareA = expenses.reduce((s, t) => s + t.shareA, 0)
  const shareB = expenses.reduce((s, t) => s + t.shareB, 0)
  const paidA = expenses.filter((t) => t.paidBy === 'A').reduce((s, t) => s + t.amount, 0)
  const paidB = expenses.filter((t) => t.paidBy === 'B').reduce((s, t) => s + t.amount, 0)
  const ours = expenses.filter((t) => t.split === 'ours' || t.split === 'custom').reduce((s, t) => s + t.amount, 0)

  async function onSettle() {
    if (confirm(`Mark as settled? This records that ${debtor} paid ${creditor} ${money(Math.abs(balance))}.`)) {
      await markSettled(balance)
    }
  }

  async function undo(id: number) {
    if (confirm('Remove this settle-up? The amount will be owed again.')) await db.settlements.delete(id)
  }

  return (
    <>
      <header className="mb-4 flex items-center gap-2">
        <Link to="/" aria-label="Back" className="-ml-2 rounded-full p-2 hover:bg-slate-200 dark:hover:bg-slate-800"><BackIcon /></Link>
        <h1 className="text-[1.9rem] leading-tight font-bold">Settle up</h1>
      </header>

      <div className="space-y-4">
        {/* Who owes whom */}
        <Card className="text-center">
          {balance === 0 ? (
            <>
              <div className="mb-2 text-5xl">🤝</div>
              <p className="text-xl font-bold">You're all square!</p>
              <p className="text-sm text-slate-500 dark:text-slate-400">Nobody owes anything right now.</p>
            </>
          ) : (
            <>
              <p className="text-slate-500 dark:text-slate-400">
                <b className="text-slate-900 dark:text-slate-100">{debtor}</b> owes <b className="text-slate-900 dark:text-slate-100">{creditor}</b>
              </p>
              <p className="my-2 font-display text-5xl font-bold tabular-nums text-indigo-600 dark:text-indigo-400">{money(Math.abs(balance))}</p>
              <button onClick={onSettle} className="mt-3 w-full rounded-2xl bg-indigo-600 py-3.5 font-semibold text-white active:scale-[0.98]">
                Mark as settled
              </button>
            </>
          )}
        </Card>

        {/* This month by person */}
        <Card>
          <h2 className="mb-3 font-semibold">{monthLabel(month)}</h2>
          <div className="grid grid-cols-2 gap-3 text-sm">
            <Stat label={`${names.A}'s share`} value={money(shareA)} />
            <Stat label={`${names.B}'s share`} value={money(shareB)} />
            <Stat label={`Paid by ${names.A}`} value={money(paidA)} />
            <Stat label={`Paid by ${names.B}`} value={money(paidB)} />
          </div>
          <p className="mt-3 text-sm text-slate-500 dark:text-slate-400">Shared ("Ours" and custom splits): <b>{money(ours)}</b></p>
        </Card>

        {/* What makes up the balance */}
        {owedSince.length > 0 && (
          <section>
            <h2 className="mb-2 px-2 text-sm font-semibold text-slate-500 dark:text-slate-400">
              {settlements.length ? 'Since the last settle-up' : 'Covered for each other'}
            </h2>
            <div className="divide-y divide-slate-100 overflow-hidden rounded-3xl shadow-sm dark:divide-slate-800">
              {owedSince.map((t) => (
                <TransactionRow key={t.id} tx={t} category={categoryById.get(t.categoryId)} settings={settings} onEdit={() => openQuickAdd(t)} showDate compact />
              ))}
            </div>
          </section>
        )}

        {/* History */}
        {settlements.length > 0 && (
          <Card>
            <h2 className="mb-2 font-semibold">Settle-up history</h2>
            <ul className="divide-y divide-slate-100 text-sm dark:divide-slate-800">
              {settlements.map((s) => (
                <li key={s.id} className="flex items-center gap-2 py-2.5">
                  <span className="flex-1">
                    {names[s.from]} paid {names[s.to]} <b>{money(s.amount)}</b>
                    <span className="block text-xs text-slate-500 dark:text-slate-400">{friendlyDate(s.date)}</span>
                  </span>
                  <button onClick={() => undo(s.id!)} className="rounded-lg px-2 py-1 text-xs font-medium text-slate-500 hover:bg-slate-100 dark:hover:bg-slate-800">Undo</button>
                </li>
              ))}
            </ul>
          </Card>
        )}
      </div>
    </>
  )
}

function Stat({ label, value }: { label: string; value: string }) {
  return (
    <div className="rounded-2xl bg-slate-50 p-3 dark:bg-slate-800">
      <p className="truncate text-xs text-slate-500 dark:text-slate-400">{label}</p>
      <p className="text-lg font-bold tabular-nums">{value}</p>
    </div>
  )
}
