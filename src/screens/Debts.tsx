// Debt payoff plan: your credit cards and loans, and the month you'll be debt-free
// if you keep paying what you planned (plus any extra you choose to add).
import { useLiveQuery } from 'dexie-react-hooks'
import { useState } from 'react'
import { Link } from 'react-router-dom'
import { DebtPaymentSheet, DebtSheet } from '../components/DebtSheet'
import { BackIcon } from '../components/Icons'
import { Card, inputClass, Segmented } from '../components/ui'
import { db, type Debt } from '../db/db'
import { durationWords, monthlyInterest, monthsFromNow, simulate, type Strategy } from '../lib/debts'
import { formatMoney, toCents } from '../lib/money'
import { useSettings } from '../lib/useSettings'

export default function Debts() {
  const settings = useSettings()
  const debts = useLiveQuery(() => db.debts.orderBy('order').toArray())
  const [editing, setEditing] = useState<Debt | 'new' | null>(null)
  const [paying, setPaying] = useState<Debt | null>(null)
  // What's typed in "Extra each month" (null = show the saved amount).
  const [typedExtra, setExtraText] = useState<string | null>(null)
  const savedExtra = settings?.debtExtra ?? 0
  const extraText = typedExtra ?? (savedExtra ? String(savedExtra / 100) : '')

  if (!settings || !debts) return null
  const money = (c: number) => formatMoney(c, settings.currency)
  const names = { A: settings.personA, B: settings.personB, ours: 'Shared' }
  const strategy: Strategy = settings.debtStrategy ?? 'avalanche'
  const extra = toCents(extraText)
  const open = debts.filter((d) => d.balance > 0)
  const totalOwed = open.reduce((s, d) => s + d.balance, 0)
  const totalPayment = open.reduce((s, d) => s + d.payment, 0)
  const plan = simulate(debts, extra, strategy)
  const basic = extra > 0 ? simulate(debts, 0, strategy) : plan
  const saveExtra = () => extra !== savedExtra && db.settings.update('app', { debtExtra: extra })

  return (
    <>
      <header className="mb-4 flex items-center gap-2">
        <Link to="/" aria-label="Back" className="-ml-2 rounded-full p-2 hover:bg-slate-200 dark:hover:bg-slate-800"><BackIcon /></Link>
        <h1 className="flex-1 text-[1.9rem] leading-tight font-bold">Debt payoff</h1>
        <button onClick={() => setEditing('new')} className="rounded-xl bg-indigo-600 px-3 py-1.5 text-sm font-semibold text-white">+ Add</button>
      </header>

      {debts.length === 0 ? (
        <Card className="text-center text-slate-500 dark:text-slate-400">
          <div className="mb-2 text-4xl">💳</div>
          <p>Add your credit cards and loans to see the month you'll be debt-free, and how much sooner you'd get there by paying a little extra.</p>
          <button onClick={() => setEditing('new')} className="mt-3 font-semibold text-indigo-600 dark:text-indigo-400">Add your first debt</button>
        </Card>
      ) : (
        <div className="grid gap-4 md:grid-cols-2 [&>*]:min-w-0">
          {/* The big date */}
          <div className="rounded-[2rem] bg-honey/45 p-6 md:col-span-2 md:p-8 dark:bg-honey/20">
            {open.length === 0 ? (
              <>
                <p className="text-sm font-medium text-slate-700 dark:text-slate-300">All paid off</p>
                <p className="mt-1 font-display text-[2.6rem] leading-none font-bold">🎉 Debt-free!</p>
              </>
            ) : plan.months === null ? (
              <>
                <p className="text-sm font-medium text-slate-700 dark:text-slate-300">At these payments</p>
                <p className="mt-1 font-display text-[2.2rem] leading-tight font-bold">You won't get out of debt</p>
                <p className="mt-2 text-sm text-slate-700 dark:text-slate-300">The interest is growing faster than you're paying. Raise a monthly payment or add extra below.</p>
              </>
            ) : (
              <>
                <p className="text-sm font-medium text-slate-700 dark:text-slate-300">You'll be debt-free in</p>
                <p className="mt-1 font-display text-[2.6rem] leading-none font-bold tracking-tight md:text-6xl">{monthsFromNow(plan.months)}</p>
                <p className="mt-2 text-sm text-slate-700 dark:text-slate-300">
                  {durationWords(plan.months)} from now · about <b>{money(plan.totalInterest)}</b> in interest along the way
                </p>
              </>
            )}
            <div className="mt-4 flex flex-wrap gap-2 text-sm">
              <span className="rounded-full bg-white/70 px-3 py-1 dark:bg-slate-900/60">Owed <b className="tabular-nums">{money(totalOwed)}</b></span>
              <span className="rounded-full bg-white/70 px-3 py-1 dark:bg-slate-900/60">Paying <b className="tabular-nums">{money(totalPayment + extra)}</b> a month</span>
            </div>
          </div>

          {/* Extra money and strategy */}
          <Card className="md:col-span-2">
            <h2 className="mb-1 font-semibold">Pay it off faster</h2>
            <p className="mb-3 text-sm text-slate-500 dark:text-slate-400">
              Extra money each month goes to one debt at a time. When a debt is paid off, its payment moves to the next one.
            </p>
            <div className="grid gap-3 md:grid-cols-2">
              <label className="block">
                <span className="mb-1 block text-sm font-medium">Extra each month</span>
                <input className={inputClass} inputMode="decimal" value={extraText} onChange={(e) => setExtraText(e.target.value)} onBlur={saveExtra} placeholder="0.00" />
              </label>
              <div>
                <span className="mb-1 block text-sm font-medium">Which debt first</span>
                <Segmented
                  full
                  value={strategy}
                  onChange={(v) => db.settings.update('app', { debtStrategy: v })}
                  options={[{ value: 'avalanche', label: 'Highest rate' }, { value: 'snowball', label: 'Smallest balance' }]}
                />
              </div>
            </div>
            <p className="mt-2 text-xs text-slate-500 dark:text-slate-400">
              {strategy === 'avalanche' ? 'Highest rate first saves the most money on interest.' : 'Smallest balance first gets quick wins, which helps you stay motivated.'}
            </p>
            {extra > 0 && plan.months !== null && open.length > 0 && (
              <p className="mt-3 rounded-2xl bg-emerald-50 px-4 py-3 text-sm text-emerald-800 dark:bg-emerald-950 dark:text-emerald-200">
                {basic.months === null
                  ? <>With the extra {money(extra)}, you'll actually get there. Without it, you wouldn't.</>
                  : <>The extra {money(extra)} gets you there <b>{durationWords(Math.max(0, basic.months - plan.months))} sooner</b> and saves about <b>{money(Math.max(0, basic.totalInterest - plan.totalInterest))}</b> in interest.</>}
              </p>
            )}
          </Card>

          {/* Each debt */}
          {debts.map((d) => {
            const interest = monthlyInterest(d.balance, d.apr)
            const after = plan.paidOffAfter.get(d.id!)
            const stuck = d.balance > 0 && d.payment <= interest
            return (
              <Card key={d.id}>
                <div className="mb-3 flex items-start gap-3">
                  <span className="text-3xl">{d.kind === 'card' ? '💳' : '🏦'}</span>
                  <div className="min-w-0 flex-1">
                    <h2 className="truncate font-semibold">{d.name}</h2>
                    <p className="text-xs text-slate-500 dark:text-slate-400">
                      {names[d.owner]} · {d.apr}% APR{d.dueDay ? ` · due day ${d.dueDay}` : ''}
                    </p>
                  </div>
                  <button onClick={() => setEditing(d)} className="text-sm font-medium text-slate-500">Edit</button>
                </div>
                <p className="font-display text-2xl font-bold tabular-nums">{money(d.balance)}</p>
                <p className="text-sm text-slate-500 dark:text-slate-400">Paying {money(d.payment)} a month · about {money(interest)} of that is interest</p>
                <p className={`mt-2 text-sm font-medium ${stuck ? 'text-red-600 dark:text-red-400' : ''}`}>
                  {d.balance <= 0
                    ? '🎉 Paid off'
                    : stuck && after == null
                      ? '⚠️ The payment doesn’t cover the interest'
                      : after == null
                        ? 'Not paid off in the plan'
                        : `Paid off in ${monthsFromNow(after)}`}
                </p>
                {d.balance > 0 && (
                  <button onClick={() => setPaying(d)} className="mt-3 w-full rounded-2xl bg-indigo-50 py-2.5 font-semibold text-indigo-700 dark:bg-indigo-950 dark:text-indigo-300">
                    Made a payment
                  </button>
                )}
              </Card>
            )
          })}
          <p className="text-center text-xs text-slate-400 md:col-span-2">
            Dates are estimates. Interest is worked out monthly from the APR. Update a balance from your statement now and then to keep it accurate.
          </p>
        </div>
      )}

      {editing && <DebtSheet debt={editing === 'new' ? undefined : editing} onClose={() => setEditing(null)} />}
      {paying && <DebtPaymentSheet debt={paying} onClose={() => setPaying(null)} />}
    </>
  )
}
