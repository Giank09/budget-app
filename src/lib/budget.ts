// Budget math: how much was spent per category in a month, and which color a bar should be.
import { useLiveQuery } from 'dexie-react-hooks'
import { db } from '../db/db'

// Green under 80%, yellow from 80% up to 100%, red when over budget.
export function progressColor(spent: number, budget: number) {
  if (budget <= 0) return 'bg-slate-400'
  const ratio = spent / budget
  if (ratio > 1) return 'bg-red-500'
  if (ratio >= 0.8) return 'bg-amber-400'
  return 'bg-emerald-500'
}

// Same idea, but as a plain color value (for the SVG ring on Home).
export function progressHex(spent: number, budget: number) {
  if (budget <= 0) return '#a8998b'
  const ratio = spent / budget
  if (ratio > 1) return '#f28482'
  if (ratio >= 0.8) return '#f6bd60'
  return '#6db38a'
}

// "2026-12" -> the first and last day as "2026-12-01" and "2026-12-31"
export function monthRange(month: string) {
  const [y, m] = month.split('-').map(Number)
  const last = new Date(y, m, 0).getDate() // day 0 of next month = last day of this month
  return { start: `${month}-01`, end: `${month}-${String(last).padStart(2, '0')}`, days: last }
}

// Moves a month forward or back: shiftMonth("2026-12", 1) -> "2027-01"
export function shiftMonth(month: string, by: number) {
  const [y, m] = month.split('-').map(Number)
  const d = new Date(y, m - 1 + by, 1)
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`
}

// Loads everything a budget screen needs for one month, and keeps it up to date.
// Budgets "reset" every month simply because we only count that month's transactions.
export function useMonthBudget(month: string) {
  return useLiveQuery(async () => {
    const { start, end } = monthRange(month)
    const [categories, transactions] = await Promise.all([
      db.categories.orderBy('order').toArray(),
      db.transactions.where('date').between(start, end, true, true).toArray(),
    ])
    const spentBy = new Map<number, number>()
    let totalSpent = 0
    let totalIncome = 0
    for (const t of transactions) {
      if (t.kind === 'expense') {
        spentBy.set(t.categoryId, (spentBy.get(t.categoryId) ?? 0) + t.amount)
        totalSpent += t.amount
      } else {
        totalIncome += t.amount
      }
    }
    // Show active expense categories, plus archived ones that still have spending this month.
    const expenseCategories = categories
      .filter((c) => c.kind === 'expense' && (!c.archived || spentBy.has(c.id!)))
      .map((c) => ({ ...c, spent: spentBy.get(c.id!) ?? 0 }))
    const totalBudget = expenseCategories.reduce((s, c) => s + c.budget, 0)
    return { categories, expenseCategories, transactions, totalSpent, totalIncome, totalBudget }
  }, [month])
}
