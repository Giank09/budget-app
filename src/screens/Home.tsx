// Home tab: this month at a glance.
// - "Left to spend" = total of all category budgets minus everything spent this month
// - A ring showing spent vs. budget
// - The 4 categories with the most spending, and the 5 newest transactions
import { useLiveQuery } from 'dexie-react-hooks'
import { Link } from 'react-router-dom'
import { GearIcon } from '../components/Icons'
import TransactionRow from '../components/TransactionRow'
import { Card, ProgressBar, Ring } from '../components/ui'
import { db } from '../db/db'
import { monthRange, progressColor, progressHex, useMonthBudget } from '../lib/budget'
import { monthLabel, monthOf, todayISO } from '../lib/dates'
import { listTotal } from '../lib/groceries'
import { useIncomePlan } from '../lib/income'
import { formatMoney } from '../lib/money'
import { DEFAULT_ALERT_DAYS, useBillAlerts, whenWords } from '../lib/alerts'
import { backupIsDue } from '../lib/backup'
import { friendlyDate } from '../lib/dates'
import { simulate, monthsFromNow } from '../lib/debts'
import { useSubscriptions } from '../lib/subscriptions'
import { useQuickAdd } from '../lib/quickAdd'
import { useSettleUp } from '../lib/settle'
import { useSettings } from '../lib/useSettings'

export default function Home() {
  const settings = useSettings()
  const openQuickAdd = useQuickAdd()
  const today = todayISO()
  const month = monthOf(today)
  const data = useMonthBudget(month)
  const settle = useSettleUp()
  const income = useIncomePlan(month)
  const bills = useBillAlerts(settings?.billAlertDays ?? DEFAULT_ALERT_DAYS)
  const subs = useSubscriptions()
  const debts = useLiveQuery(() => db.debts.toArray())
  // Open grocery lists, for the Groceries card.
  const grocery = useLiveQuery(async () => {
    const open = await db.groceryLists.where('status').equals('open').toArray()
    const items = await db.groceryItems.where('listId').anyOf(open.map((l) => l.id!)).toArray()
    return { stores: open.map((l) => l.store), count: items.length, total: listTotal(items) }
  })
  // The 5 newest transactions (any month), newest date first.
  const recent = useLiveQuery(async () => {
    const list = await db.transactions.orderBy('date').reverse().limit(20).toArray()
    return list.sort((a, b) => b.date.localeCompare(a.date) || b.createdAt - a.createdAt).slice(0, 5)
  })

  if (!settings || !data || !recent || !settle || !grocery || !income || !bills || !subs || !debts) return null
  const money = (c: number) => formatMoney(c, settings.currency)
  const { totalBudget, totalSpent, totalIncome, expenseCategories, categories } = data
  const left = totalBudget - totalSpent
  const daysLeft = monthRange(month).days - Number(today.slice(8)) + 1
  const topCategories = [...expenseCategories].filter((c) => c.spent > 0).sort((a, b) => b.spent - a.spent).slice(0, 4)
  const categoryById = new Map(categories.map((c) => [c.id!, c]))
  const owed = debts.reduce((s, d) => s + Math.max(0, d.balance), 0)
  const debtFree = owed > 0 ? simulate(debts, settings.debtExtra ?? 0, settings.debtStrategy ?? 'avalanche').months : 0

  return (
    <>
      <header className="mb-6 flex items-center justify-between">
        <div>
          <p className="text-sm text-slate-500 dark:text-slate-400">{monthLabel(month)}</p>
          <h1 className="text-[1.9rem] leading-tight font-bold">
            {settings.personA} & {settings.personB}
          </h1>
        </div>
        <Link to="/settings" aria-label="Settings" className="grid h-11 w-11 place-items-center rounded-full bg-white shadow-sm dark:bg-slate-900">
          <GearIcon className="h-5 w-5" />
        </Link>
      </header>

      {/* Bill alerts: bills and debt payments due in the next few days */}
      {bills.alerts.length > 0 && (
        <section aria-label="Bills due soon" className="mb-4 rounded-3xl bg-white p-4 shadow-sm dark:bg-slate-900">
          <div className="mb-2 flex items-center gap-2 px-1">
            <span className="grid h-8 w-8 place-items-center rounded-xl bg-coral/25 text-base">🔔</span>
            <h2 className="flex-1 font-semibold">{bills.alerts.length === 1 ? 'A bill is due soon' : `${bills.alerts.length} bills are due soon`}</h2>
            <Link to="/recurring" className="text-sm font-medium text-slate-600 dark:text-slate-300">Bills ›</Link>
          </div>
          <ul className="space-y-2">
            {bills.alerts.map((a) => (
              <li key={a.key} className="flex items-center gap-3 rounded-2xl bg-slate-50 px-3 py-2.5 dark:bg-slate-800/60">
                <span className="text-xl">{a.icon}</span>
                <span className="min-w-0 flex-1">
                  <span className="block truncate text-sm font-semibold">{a.name}</span>
                  <span className={`block text-xs ${a.daysAway === 0 ? 'font-semibold text-red-600 dark:text-red-400' : 'text-slate-500 dark:text-slate-400'}`}>
                    Due {whenWords(a.daysAway)}{a.daysAway > 1 ? ` (${friendlyDate(a.date)})` : ''}
                  </span>
                </span>
                <span className="shrink-0 text-sm font-semibold tabular-nums">{money(a.amount)}</span>
                <button onClick={() => bills.dismiss(a)} className="shrink-0 rounded-xl bg-white px-3 py-1.5 text-xs font-semibold text-slate-600 shadow-sm dark:bg-slate-900 dark:text-slate-300">
                  Got it
                </button>
              </li>
            ))}
          </ul>
        </section>
      )}

      {/* Reminder when there hasn't been a backup in 30 days */}
      {backupIsDue(settings.lastBackupAt, settings.createdAt) && (
        <Link to="/settings" className="mb-4 flex items-center gap-3 rounded-3xl bg-amber-50 p-4 text-sm text-amber-900 dark:bg-amber-950 dark:text-amber-200">
          <span className="text-2xl">💾</span>
          <span className="flex-1">
            <b>Time for a backup.</b> {settings.lastBackupAt ? "It's been over 30 days since your last one." : "You haven't made one yet."} Tap to open Settings.
          </span>
        </Link>
      )}

      <div className="grid gap-4 md:grid-cols-2 [&>*]:min-w-0">
        {/* The big number and the ring, on a solid berry "envelope" card */}
        <div className="relative overflow-hidden rounded-[2rem] bg-rose p-6 text-slate-900 md:col-span-2 md:p-8 dark:bg-indigo-900 dark:text-white">
          {/* The flap of the envelope: a soft V shape across the top */}
          <svg aria-hidden className="pointer-events-none absolute inset-x-0 top-0 h-24 w-full text-white/40 dark:text-white/[0.06]" viewBox="0 0 100 24" preserveAspectRatio="none">
            <path d="M0 0 L50 22 L100 0 Z" fill="currentColor" />
          </svg>
          <div className="relative flex flex-col items-center gap-6 md:flex-row md:justify-between">
            <div className="text-center md:text-left">
              <p className="text-sm font-medium text-slate-700 dark:text-indigo-200">{left < 0 ? 'Over budget this month' : 'Left to spend this month'}</p>
              <p className={`mt-1 font-display text-[3.5rem] leading-none font-bold tracking-tight tabular-nums md:text-7xl ${left < 0 ? 'text-red-600 dark:text-red-400' : ''}`}>
                {left < 0 && '−'}{money(Math.abs(left))}
              </p>
              {left > 0 && daysLeft > 0 && (
                <p className="mt-3 text-sm text-slate-700 dark:text-indigo-200">
                  {daysLeft} {daysLeft === 1 ? 'day' : 'days'} left, about <b className="font-semibold text-slate-900 dark:text-white">{money(Math.floor(left / daysLeft))}</b> a day
                </p>
              )}
            </div>
            <Ring value={totalSpent} max={totalBudget} color={progressHex(totalSpent, totalBudget)} size={160} trackClass="stroke-white/60 dark:stroke-white/15">
              <span className="text-xs text-slate-700 dark:text-indigo-200">Spent</span>
              <span className="font-display text-xl font-bold tabular-nums">{money(totalSpent)}</span>
              <span className="text-xs text-slate-700 dark:text-indigo-200">of {money(totalBudget)}</span>
            </Ring>
          </div>
        </div>

        {/* Monthly income */}
        <Link to="/income" className="flex items-center gap-3 rounded-3xl bg-white p-5 shadow-sm md:col-span-2 dark:bg-slate-900">
          <span className="grid h-11 w-11 place-items-center rounded-2xl bg-emerald-100 text-2xl dark:bg-emerald-950">💵</span>
          <span className="min-w-0 flex-1">
            <span className="block font-semibold">Monthly income</span>
            <span className="block text-sm text-slate-500 dark:text-slate-400">
              {income.totalExpected === 0
                ? `Add what ${settings.personA} and ${settings.personB} earn each month`
                : income.totalExpected >= totalBudget
                  ? `${money(income.totalExpected)} a month · ${money(income.totalExpected - totalBudget)} not budgeted yet`
                  : `${money(income.totalExpected)} a month · budgets are ${money(totalBudget - income.totalExpected)} over`}
            </span>
          </span>
          <span className="text-slate-400">›</span>
        </Link>

        {/* Grocery lists */}
        <Link to="/groceries" className="flex items-center gap-3 rounded-3xl bg-white p-5 shadow-sm md:col-span-2 dark:bg-slate-900">
          <span className="grid h-11 w-11 place-items-center rounded-2xl bg-teal/30 text-2xl">🛒</span>
          <span className="min-w-0 flex-1">
            <span className="block font-semibold">Groceries</span>
            <span className="block truncate text-sm text-slate-500 dark:text-slate-400">
              {grocery.stores.length === 0
                ? "Make a list for Aldi or Sam's Club"
                : `${grocery.stores.join(', ')} · ${grocery.count} ${grocery.count === 1 ? 'item' : 'items'} · ${money(grocery.total)}`}
            </span>
          </span>
          <span className="text-slate-400">›</span>
        </Link>

        {/* Settle up summary: tap to open the Settle up screen */}
        <Link to="/settle" className="flex items-center gap-3 rounded-3xl bg-white p-5 shadow-sm dark:bg-slate-900">
          <span className="grid h-11 w-11 place-items-center rounded-2xl bg-slate-100 text-2xl dark:bg-slate-800">🤝</span>
          <span className="flex-1">
            <span className="block font-semibold">Settle up</span>
            <span className="block text-sm text-slate-500 dark:text-slate-400">
              {settle.balance === 0
                ? "You're all square"
                : `${settle.balance > 0 ? settings.personB : settings.personA} owes ${settle.balance > 0 ? settings.personA : settings.personB} ${money(Math.abs(settle.balance))}`}
            </span>
          </span>
          <span className="text-slate-400">›</span>
        </Link>

        {/* Link to the monthly summary chart */}
        <Link to="/summary" className="flex items-center gap-3 rounded-3xl bg-white p-5 shadow-sm dark:bg-slate-900">
          <span className="grid h-11 w-11 place-items-center rounded-2xl bg-slate-100 text-2xl dark:bg-slate-800">📊</span>
          <span className="flex-1">
            <span className="block font-semibold">Monthly summary</span>
            <span className="block text-sm text-slate-500 dark:text-slate-400">Spending by category vs. last month</span>
          </span>
          <span className="text-slate-400">›</span>
        </Link>

        {/* Spending trends */}
        <Link to="/trends" className="flex items-center gap-3 rounded-3xl bg-white p-5 shadow-sm dark:bg-slate-900">
          <span className="grid h-11 w-11 place-items-center rounded-2xl bg-teal/30 text-2xl">📈</span>
          <span className="flex-1">
            <span className="block font-semibold">Spending trends</span>
            <span className="block text-sm text-slate-500 dark:text-slate-400">Each category, month by month</span>
          </span>
          <span className="text-slate-400">›</span>
        </Link>

        {/* Debt payoff */}
        <Link to="/debts" className="flex items-center gap-3 rounded-3xl bg-white p-5 shadow-sm dark:bg-slate-900">
          <span className="grid h-11 w-11 place-items-center rounded-2xl bg-honey/40 text-2xl">💳</span>
          <span className="min-w-0 flex-1">
            <span className="block font-semibold">Debt payoff</span>
            <span className="block truncate text-sm text-slate-500 dark:text-slate-400">
              {debts.length === 0
                ? 'Add cards or loans to see your debt-free date'
                : owed === 0
                  ? 'All paid off 🎉'
                  : debtFree === null
                    ? `${money(owed)} owed · payments don't cover interest`
                    : `${money(owed)} owed · debt-free ${monthsFromNow(debtFree)}`}
            </span>
          </span>
          <span className="text-slate-400">›</span>
        </Link>

        {/* Subscription finder */}
        <Link to="/subscriptions" className="flex items-center gap-3 rounded-3xl bg-white p-5 shadow-sm md:col-span-2 dark:bg-slate-900">
          <span className="grid h-11 w-11 place-items-center rounded-2xl bg-rose/60 text-2xl dark:bg-rose/25">🔁</span>
          <span className="min-w-0 flex-1">
            <span className="block font-semibold">Subscriptions</span>
            <span className="block truncate text-sm text-slate-500 dark:text-slate-400">
              {subs.found.length === 0
                ? 'Finds charges that repeat every month'
                : `${subs.found.length} found · ${money(subs.totalPerMonth)} a month`}
            </span>
          </span>
          <span className="text-slate-400">›</span>
        </Link>

        {/* Top categories */}
        <Card>
          <div className="mb-3 flex items-center justify-between">
            <h2 className="font-semibold">Top categories</h2>
            <Link to="/budget" className="text-sm font-medium text-indigo-600 dark:text-indigo-400">See all</Link>
          </div>
          {topCategories.length === 0 ? (
            <p className="text-sm text-slate-500 dark:text-slate-400">No spending yet this month.</p>
          ) : (
            <div className="space-y-4">
              {topCategories.map((c) => (
                <Link key={c.id} to={`/budget/${c.id}`} className="block">
                  <div className="mb-1.5 flex items-center gap-2 text-sm">
                    <span>{c.icon}</span>
                    <span className="flex-1 font-medium">{c.name}</span>
                    <span className="tabular-nums">
                      <b>{money(c.spent)}</b>
                      {c.budget > 0 && <span className="text-slate-500 dark:text-slate-400"> / {money(c.budget)}</span>}
                    </span>
                  </div>
                  <ProgressBar value={c.spent} max={c.budget} color={progressColor(c.spent, c.budget)} />
                </Link>
              ))}
            </div>
          )}
          {totalIncome > 0 && (
            <p className="mt-4 border-t border-slate-100 pt-3 text-sm text-slate-500 dark:border-slate-800 dark:text-slate-400">
              Income this month: <b className="text-emerald-600 dark:text-emerald-400">{money(totalIncome)}</b>
            </p>
          )}
        </Card>

        {/* Recent transactions */}
        <Card flush>
          <div className="flex items-center justify-between px-5 pt-5 pb-2">
            <h2 className="font-semibold">Recent</h2>
            <Link to="/transactions" className="text-sm font-medium text-indigo-600 dark:text-indigo-400">See all</Link>
          </div>
          {recent.length === 0 ? (
            <p className="px-5 pb-5 text-sm text-slate-500 dark:text-slate-400">Nothing yet. Tap + to add your first expense.</p>
          ) : (
            <div className="divide-y divide-slate-100 overflow-hidden rounded-b-3xl dark:divide-slate-800">
              {recent.map((t) => (
                <TransactionRow key={t.id} tx={t} category={categoryById.get(t.categoryId)} settings={settings} onEdit={() => openQuickAdd(t)} showDate compact />
              ))}
            </div>
          )}
        </Card>
      </div>
    </>
  )
}
