// Monthly income: what each of you earns in a normal month, the total, and how it
// compares with your budgets ("not budgeted yet") and with what has come in so far.
import { useState } from 'react'
import { Link } from 'react-router-dom'
import { BackIcon } from '../components/Icons'
import { GotPaidSheet, IncomeSheet } from '../components/IncomeSheet'
import { Card, ProgressBar } from '../components/ui'
import type { Income as IncomeSource } from '../db/db'
import { useMonthBudget } from '../lib/budget'
import { monthLabel, monthOf, todayISO } from '../lib/dates'
import { EVERY_WORDS, monthlyAmount, useIncomePlan, type Who } from '../lib/income'
import { formatMoney } from '../lib/money'
import { useSettings } from '../lib/useSettings'

export default function Income() {
  const settings = useSettings()
  const month = monthOf(todayISO())
  const plan = useIncomePlan(month)
  const budget = useMonthBudget(month)
  const [editing, setEditing] = useState<IncomeSource | Who | null>(null)
  const [paying, setPaying] = useState<IncomeSource | null>(null)

  if (!settings || !plan || !budget) return null
  const money = (c: number) => formatMoney(c, settings.currency)
  const names: Record<Who, string> = { A: settings.personA, B: settings.personB, ours: 'Shared' }
  const total = plan.totalExpected
  const unbudgeted = total - budget.totalBudget
  const afterSpending = total - budget.totalSpent
  // Show both people always; "Shared" only when it has something in it.
  const groups: Who[] = plan.incomes.some((i) => i.person === 'ours') ? ['A', 'B', 'ours'] : ['A', 'B']

  return (
    <>
      <header className="mb-4 flex items-center gap-2">
        <Link to="/" aria-label="Back" className="-ml-2 rounded-full p-2 hover:bg-slate-200 dark:hover:bg-slate-800">
          <BackIcon />
        </Link>
        <h1 className="flex-1 text-[1.9rem] leading-tight font-bold">Monthly income</h1>
        <button onClick={() => setEditing('A')} className="rounded-xl bg-indigo-600 px-3 py-1.5 text-sm font-semibold text-white">+ Add</button>
      </header>

      <div className="grid gap-4 md:grid-cols-2 [&>*]:min-w-0">
        {/* The big total */}
        <div className="rounded-[2rem] bg-teal/35 p-6 md:col-span-2 md:p-8 dark:bg-teal/25">
          <p className="text-sm font-medium text-slate-700 dark:text-slate-300">Together you bring in</p>
          <p className="mt-1 font-display text-[3rem] leading-none font-bold tracking-tight tabular-nums md:text-6xl">{money(total)}</p>
          <p className="mt-1 text-sm text-slate-700 dark:text-slate-300">in a normal month</p>
          <div className="mt-4 flex flex-wrap gap-2 text-sm">
            {groups.map((g) => (
              <span key={g} className="rounded-full bg-white/70 px-3 py-1 dark:bg-slate-900/60">
                {names[g]} <b className="tabular-nums">{money(plan.expected[g])}</b>
              </span>
            ))}
          </div>
        </div>

        {total === 0 ? (
          <Card className="text-center text-slate-500 md:col-span-2 dark:text-slate-400">
            <div className="mb-2 text-4xl">💵</div>
            <p>Add each of your paychecks (and anything else that comes in) to see how much you have to budget each month.</p>
            <button onClick={() => setEditing('A')} className="mt-3 font-semibold text-indigo-600 dark:text-indigo-400">Add your first income</button>
          </Card>
        ) : (
          <>
            {/* Income vs. budgets */}
            <Card>
              <h2 className="mb-3 font-semibold">Your plan</h2>
              <div className="space-y-1.5 text-sm tabular-nums">
                <Row label="Monthly income" value={money(total)} />
                <Row label="Budgets (Budget tab)" value={`− ${money(budget.totalBudget)}`} />
                <div className="border-t border-slate-100 pt-1.5 dark:border-slate-800">
                  <Row
                    label={unbudgeted >= 0 ? 'Not budgeted yet' : 'Budgets are more than income by'}
                    value={money(Math.abs(unbudgeted))}
                    strong
                    tone={unbudgeted >= 0 ? 'good' : 'bad'}
                  />
                </div>
              </div>
              <p className="mt-3 text-sm text-slate-500 dark:text-slate-400">
                {unbudgeted > 0
                  ? 'You can give this money a budget, or put it toward a savings goal.'
                  : unbudgeted === 0
                    ? 'Every dollar has a job. Nice.'
                    : 'Lower a budget or two on the Budget tab so your plan fits what you earn.'}
              </p>
              <div className="mt-2 flex gap-4 text-sm font-semibold text-indigo-600 dark:text-indigo-400">
                <Link to="/budget">Budgets</Link>
                <Link to="/goals">Goals</Link>
              </div>
            </Card>

            {/* What has actually happened this month */}
            <Card>
              <h2 className="mb-3 font-semibold">{monthLabel(month)} so far</h2>
              <div className="mb-1 flex items-end justify-between text-sm">
                <span>Received <b className="text-lg tabular-nums">{money(plan.totalGot)}</b> <span className="text-slate-500 dark:text-slate-400">of {money(total)}</span></span>
              </div>
              <ProgressBar value={plan.totalGot} max={total} color="bg-emerald-500" />
              <div className="mt-4 space-y-1.5 text-sm tabular-nums">
                <Row label="Spent so far" value={money(budget.totalSpent)} />
                <Row
                  label={afterSpending >= 0 ? 'Left from this month’s income' : 'Spent more than you earn by'}
                  value={money(Math.abs(afterSpending))}
                  strong
                  tone={afterSpending >= 0 ? 'good' : 'bad'}
                />
              </div>
              <p className="mt-3 text-xs text-slate-500 dark:text-slate-400">Tap “Got paid” when a paycheck arrives to add it here and to Transactions.</p>
            </Card>
          </>
        )}

        {/* One card per person, with each income source */}
        {groups.map((g) => {
          const list = plan.incomes.filter((i) => i.person === g)
          return (
            <Card key={g} flush>
              <div className="flex items-center justify-between px-5 pt-5 pb-2">
                <h2 className="font-semibold">{names[g]}</h2>
                <span className="text-sm text-slate-500 tabular-nums dark:text-slate-400">
                  {money(plan.got[g])} of <b className="text-slate-900 dark:text-slate-100">{money(plan.expected[g])}</b> this month
                </span>
              </div>
              <div className="divide-y divide-slate-100 dark:divide-slate-800">
                {list.map((i) => (
                  <div key={i.id} className="flex items-center gap-3 px-5 py-3">
                    <button onClick={() => setEditing(i)} className="min-w-0 flex-1 text-left">
                      <span className="block truncate font-medium">{i.name}</span>
                      <span className="block text-xs text-slate-500 tabular-nums dark:text-slate-400">
                        {money(i.amount)} {EVERY_WORDS[i.every]}
                        {i.every !== 'month' && <> · about {money(monthlyAmount(i))} a month</>}
                      </span>
                    </button>
                    <button onClick={() => setPaying(i)} className="shrink-0 rounded-xl bg-emerald-50 px-3 py-1.5 text-sm font-semibold text-emerald-700 dark:bg-emerald-950 dark:text-emerald-300">
                      Got paid
                    </button>
                  </div>
                ))}
              </div>
              <button onClick={() => setEditing(g)} className="w-full px-5 pt-2 pb-5 text-left text-sm font-semibold text-indigo-600 dark:text-indigo-400">
                + Add {g === 'ours' ? 'shared' : `${names[g]}'s`} income
              </button>
            </Card>
          )
        })}
      </div>

      {editing && (
        <IncomeSheet
          income={typeof editing === 'object' ? editing : undefined}
          defaultPerson={typeof editing === 'string' ? editing : undefined}
          onClose={() => setEditing(null)}
        />
      )}
      {paying && <GotPaidSheet income={paying} onClose={() => setPaying(null)} />}
    </>
  )
}

function Row({ label, value, strong, tone }: { label: string; value: string; strong?: boolean; tone?: 'good' | 'bad' }) {
  const color = tone === 'good' ? 'text-emerald-600 dark:text-emerald-400' : tone === 'bad' ? 'text-red-600 dark:text-red-400' : ''
  return (
    <div className={`flex items-center justify-between gap-3 ${strong ? 'font-semibold' : ''}`}>
      <span className={strong ? '' : 'text-slate-600 dark:text-slate-300'}>{label}</span>
      <span className={color}>{value}</span>
    </div>
  )
}
