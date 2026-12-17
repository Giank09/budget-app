// Monthly income math: turns each paycheck into a monthly amount, and compares the
// total with your budgets and with what has actually come in this month.
import { useLiveQuery } from 'dexie-react-hooks'
import { db, type Income, type PayEvery } from '../db/db'
import { monthRange } from './budget'

export const PAY_EVERY: { value: PayEvery; label: string; perMonth: number }[] = [
  { value: 'month', label: 'Monthly', perMonth: 1 },
  { value: 'twice', label: 'Twice a month', perMonth: 2 },
  { value: '2weeks', label: 'Every 2 weeks', perMonth: 26 / 12 }, // 26 paychecks a year
  { value: 'week', label: 'Weekly', perMonth: 52 / 12 },
]

// Words used after the amount: "$1,000 every 2 weeks"
export const EVERY_WORDS: Record<PayEvery, string> = {
  month: 'a month',
  twice: 'twice a month',
  '2weeks': 'every 2 weeks',
  week: 'a week',
}

// What one income source adds up to in an average month, in cents.
export function monthlyAmount(i: Pick<Income, 'amount' | 'every'>) {
  const per = PAY_EVERY.find((p) => p.value === i.every)?.perMonth ?? 1
  return Math.round(i.amount * per)
}

export type Who = 'A' | 'B' | 'ours'

// Everything the Income screen and the Home card need, kept up to date.
export function useIncomePlan(month: string) {
  return useLiveQuery(async () => {
    const { start, end } = monthRange(month)
    const [incomes, received] = await Promise.all([
      db.incomes.orderBy('order').toArray(),
      db.transactions.where('date').between(start, end, true, true).filter((t) => t.kind === 'income').toArray(),
    ])
    const expected: Record<Who, number> = { A: 0, B: 0, ours: 0 }
    for (const i of incomes) expected[i.person] += monthlyAmount(i)
    // Money that actually came in this month (income you added with + or "Got paid").
    const got: Record<Who, number> = { A: 0, B: 0, ours: 0 }
    for (const t of received) got[t.split === 'A' || t.split === 'B' ? t.split : 'ours'] += t.amount
    return {
      incomes,
      expected,
      got,
      totalExpected: expected.A + expected.B + expected.ours,
      totalGot: got.A + got.B + got.ours,
    }
  }, [month])
}
