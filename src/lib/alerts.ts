// Bill alerts: which recurring bills and debt payments are due in the next few days.
// Shown as a card at the top of Home. (iPhones only allow real push notifications from a
// web app through a push server, so the heads-up appears when you open the app.)
import { useLiveQuery } from 'dexie-react-hooks'
import { useState } from 'react'
import { db } from '../db/db'
import { toISO, todayISO } from './dates'

export const DEFAULT_ALERT_DAYS = 3

export interface BillAlert {
  key: string // used to remember "Got it" for this one due date
  name: string
  icon: string
  amount: number // cents
  date: string // "YYYY-MM-DD"
  daysAway: number // 0 = today
  what: 'bill' | 'debt'
}

// The next date (today or later) that falls on this day of the month.
// Days past the end of a short month (e.g. the 31st in February) use the last day.
export function nextOnDay(day: number, today = todayISO()) {
  const [y, m, d] = today.split('-').map(Number)
  const on = (yy: number, mm: number) => new Date(yy, mm - 1, Math.min(day, new Date(yy, mm, 0).getDate()))
  let next = on(y, m)
  if (next.getDate() < d) next = on(m === 12 ? y + 1 : y, m === 12 ? 1 : m + 1)
  return toISO(next)
}

function daysBetween(a: string, b: string) {
  const [y1, m1, d1] = a.split('-').map(Number)
  const [y2, m2, d2] = b.split('-').map(Number)
  return Math.round((Date.UTC(y2, m2 - 1, d2) - Date.UTC(y1, m1 - 1, d1)) / 86_400_000)
}

const seenKey = (a: BillAlert) => `alertSeen:${a.key}:${a.date}`

// Everything due within `days` days, soonest first, minus the ones you tapped "Got it" on.
export function useBillAlerts(days: number) {
  const [, setTick] = useState(0)
  const all = useLiveQuery(async () => {
    const today = todayISO()
    const [bills, debts, categories] = await Promise.all([db.recurring.toArray(), db.debts.toArray(), db.categories.toArray()])
    const iconOf = new Map(categories.map((c) => [c.id!, c.icon]))
    const list: BillAlert[] = []
    for (const b of bills) {
      if (!b.active || b.kind !== 'expense') continue
      const date = nextOnDay(b.dayOfMonth, today)
      list.push({ key: `bill:${b.uid ?? b.id}`, name: b.name, icon: iconOf.get(b.categoryId) ?? '🧾', amount: b.amount, date, daysAway: daysBetween(today, date), what: 'bill' })
    }
    for (const d of debts) {
      if (!d.dueDay || d.balance <= 0) continue
      const date = nextOnDay(d.dueDay, today)
      list.push({ key: `debt:${d.uid ?? d.id}`, name: `${d.name} payment`, icon: d.kind === 'card' ? '💳' : '🏦', amount: Math.min(d.payment, d.balance), date, daysAway: daysBetween(today, date), what: 'debt' })
    }
    return list.sort((a, b) => a.daysAway - b.daysAway || b.amount - a.amount)
  })
  if (!all) return undefined
  return {
    alerts: days <= 0 ? [] : all.filter((a) => a.daysAway <= days && !localStorage.getItem(seenKey(a))),
    // Hide one until its next due date (remembered on this phone only).
    dismiss(a: BillAlert) {
      localStorage.setItem(seenKey(a), '1')
      setTick((t) => t + 1)
    },
  }
}

// "today", "tomorrow", "in 3 days"
export function whenWords(daysAway: number) {
  return daysAway === 0 ? 'today' : daysAway === 1 ? 'tomorrow' : `in ${daysAway} days`
}
