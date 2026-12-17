// Debt payoff math. Each month, interest is added to every balance, then every debt gets
// its planned payment. Any extra money (and the payment of a debt that's already paid off)
// goes to one debt at a time:
//   avalanche = highest interest rate first (saves the most money)
//   snowball  = smallest balance first (quick wins, keeps you motivated)
import type { Debt } from '../db/db'

export type Strategy = 'avalanche' | 'snowball'
const MAX_MONTHS = 600 // 50 years: if it takes longer, the payments don't cover the interest

export interface PayoffPlan {
  months: number | null // months until debt-free (null = never, at these payments)
  totalInterest: number // cents of interest paid along the way
  paidOffAfter: Map<number, number | null> // debt id -> months until that debt is paid off
}

// Interest for one month, in cents.
export function monthlyInterest(balance: number, apr: number) {
  return Math.round((balance * apr) / 100 / 12)
}

export function simulate(debts: Debt[], extra: number, strategy: Strategy): PayoffPlan {
  const live = debts.filter((d) => d.balance > 0).map((d) => ({ id: d.id!, bal: d.balance, apr: d.apr, pay: d.payment }))
  const paidOffAfter = new Map<number, number | null>(debts.map((d) => [d.id!, d.balance > 0 ? null : 0]))
  const budget = live.reduce((s, d) => s + d.pay, 0) + extra // the same total goes out every month
  let totalInterest = 0
  for (let month = 1; month <= MAX_MONTHS; month++) {
    const open = live.filter((d) => d.bal > 0)
    if (open.length === 0) return { months: month - 1, totalInterest, paidOffAfter }
    for (const d of open) {
      const i = monthlyInterest(d.bal, d.apr)
      d.bal += i
      totalInterest += i
    }
    // Everyone gets their own payment first...
    let pool = budget
    for (const d of open) {
      const p = Math.min(d.pay, d.bal, pool)
      d.bal -= p
      pool -= p
    }
    // ...then what's left goes to the target debt(s) in order.
    const order = [...open].sort((a, b) => (strategy === 'avalanche' ? b.apr - a.apr || a.bal - b.bal : a.bal - b.bal || b.apr - a.apr))
    for (const d of order) {
      if (pool <= 0) break
      const p = Math.min(d.bal, pool)
      d.bal -= p
      pool -= p
    }
    for (const d of open) if (d.bal <= 0 && paidOffAfter.get(d.id) === null) paidOffAfter.set(d.id, month)
  }
  return { months: live.every((d) => d.bal <= 0) ? MAX_MONTHS : null, totalInterest, paidOffAfter }
}

// 0 -> "This month", 14 -> "February 2028"
export function monthsFromNow(months: number) {
  const d = new Date()
  d.setDate(1)
  d.setMonth(d.getMonth() + months)
  return d.toLocaleDateString(undefined, { month: 'long', year: 'numeric' })
}

// 14 -> "1 year, 2 months"
export function durationWords(months: number) {
  const y = Math.floor(months / 12)
  const m = months % 12
  const part = (n: number, w: string) => `${n} ${w}${n === 1 ? '' : 's'}`
  if (y === 0) return part(m, 'month')
  return m === 0 ? part(y, 'year') : `${part(y, 'year')}, ${part(m, 'month')}`
}
