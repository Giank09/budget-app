// Subscription finder: looks through the last year of expenses (from linked banks and ones
// you typed) for charges from the same place, for about the same amount, on a regular schedule.
import { useLiveQuery } from 'dexie-react-hooks'
import { db, type Person, type Split, type Transaction } from '../db/db'
import { toISO, todayISO } from './dates'

export type Every = 'week' | 'month' | 'year'

export interface FoundCharge {
  key: string
  name: string // as it last appeared, e.g. "Netflix.com"
  amount: number // the latest charge, cents
  every: Every
  perMonth: number // cents a month, for the total
  count: number
  lastDate: string
  nextDate: string
  categoryId: number
  paidBy: Person
  split: Split
  shareA: number
  fromBank: boolean
}

// "NETFLIX.COM 866-579-7172" and "Netflix.com" both become "netflix com".
export function chargeKey(name: string) {
  return name
    .toLowerCase()
    .replace(/\d+/g, ' ')
    .replace(/[^a-z]+/g, ' ')
    .trim()
    .split(' ')
    .filter((w) => w.length > 1 && !['sq', 'tst', 'pp', 'paypal', 'pos', 'ach', 'debit', 'purchase', 'recurring'].includes(w))
    .slice(0, 3)
    .join(' ')
}

// "NETFLIX.COM 866-579-7172" -> "NETFLIX.COM" (drops phone numbers and long reference numbers).
function tidyName(name: string) {
  return name.replace(/[#*]?\s*[\d-]{4,}.*$/, '').trim() || name
}

const SCHEDULES: { every: Every; min: number; max: number; days: number; minCount: number }[] = [
  { every: 'week', min: 6, max: 8, days: 7, minCount: 4 },
  { every: 'month', min: 26, max: 35, days: 30.44, minCount: 2 },
  { every: 'year', min: 350, max: 380, days: 365.25, minCount: 2 },
]

const dayNum = (iso: string) => {
  const [y, m, d] = iso.split('-').map(Number)
  return Date.UTC(y, m - 1, d) / 86_400_000
}
const median = (xs: number[]) => {
  const s = [...xs].sort((a, b) => a - b)
  const mid = Math.floor(s.length / 2)
  return s.length % 2 ? s[mid] : (s[mid - 1] + s[mid]) / 2
}

export function findRepeating(transactions: Transaction[], ignore: Set<string>, billKeys: Set<string>, today = todayISO()): FoundCharge[] {
  const groups = new Map<string, Transaction[]>()
  for (const t of transactions) {
    if (t.kind !== 'expense' || t.recurringId) continue // recurring bills are already tracked
    const key = chargeKey(t.bankMerchant || t.note || '')
    if (!key || ignore.has(key) || billKeys.has(key)) continue
    groups.set(key, [...(groups.get(key) ?? []), t])
  }

  const found: FoundCharge[] = []
  for (const [key, list] of groups) {
    // One charge per day (two Starbucks on the same day count once).
    const byDay = new Map<string, Transaction>()
    for (const t of list) if (!byDay.has(t.date)) byDay.set(t.date, t)
    const txs = [...byDay.values()].sort((a, b) => a.date.localeCompare(b.date))
    if (txs.length < 2) continue
    const gaps = txs.slice(1).map((t, i) => dayNum(t.date) - dayNum(txs[i].date))
    const gap = median(gaps)
    const sched = SCHEDULES.find((s) => gap >= s.min && gap <= s.max)
    if (!sched || txs.length < sched.minCount) continue
    // Most gaps must fit the schedule (one skipped or late month is fine).
    if (gaps.filter((g) => g >= sched.min && g <= sched.max).length / gaps.length < 0.7) continue
    // The amounts must be about the same (subscriptions rarely change; grocery trips do).
    const recent = txs.slice(-4).map((t) => t.amount)
    const mid = median(recent)
    // Two charges must match closely; weekly ones too (so weekly grocery trips aren't counted).
    const tolerance = txs.length === 2 || sched.every === 'week' ? 0.05 : 0.15
    if (recent.some((a) => Math.abs(a - mid) > mid * tolerance)) continue
    const last = txs[txs.length - 1]
    // Still going? The next charge shouldn't be long overdue.
    if (dayNum(today) - dayNum(last.date) > sched.days * 1.5 + 5) continue
    const next = new Date(dayNum(last.date) * 86_400_000)
    if (sched.every === 'week') next.setUTCDate(next.getUTCDate() + 7)
    else if (sched.every === 'month') next.setUTCMonth(next.getUTCMonth() + 1)
    else next.setUTCFullYear(next.getUTCFullYear() + 1)
    found.push({
      key,
      name: tidyName(last.note || last.bankMerchant || key),
      amount: last.amount,
      every: sched.every,
      perMonth: Math.round((last.amount * 30.44) / sched.days),
      count: txs.length,
      lastDate: last.date,
      nextDate: toISO(new Date(next.getUTCFullYear(), next.getUTCMonth(), next.getUTCDate())),
      categoryId: last.categoryId,
      paidBy: last.paidBy,
      split: last.split,
      shareA: last.shareA,
      fromBank: !!last.fromBank,
    })
  }
  return found.sort((a, b) => b.perMonth - a.perMonth)
}

// Everything the Subscriptions screen and Home card need, kept up to date.
export function useSubscriptions() {
  return useLiveQuery(async () => {
    const since = new Date()
    since.setDate(since.getDate() - 400)
    const [transactions, ignored, bills] = await Promise.all([
      db.transactions.where('date').aboveOrEqual(toISO(since)).toArray(),
      db.ignoredCharges.toArray(),
      db.recurring.toArray(),
    ])
    const billKeys = new Set(bills.map((b) => chargeKey(b.name)).filter(Boolean))
    const found = findRepeating(transactions, new Set(ignored.map((i) => i.key)), billKeys)
    return { found, ignored, totalPerMonth: found.reduce((s, f) => s + f.perMonth, 0) }
  })
}

export const EVERY_LABEL: Record<Every, string> = { week: 'every week', month: 'every month', year: 'every year' }
