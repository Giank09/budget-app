// "Settle up" math: who owes whom from shared expenses.
//
// For each expense, the person who paid covered the other person's share.
//   Gian pays $40 "Ours" -> Maria owes Gian $20
//   Maria pays $30 that is all Gian's -> Gian owes Maria $30
// "Mark as settled" saves a payment that brings the balance back to zero.
// Income is not included: it doesn't create debts between you.
import { useLiveQuery } from 'dexie-react-hooks'
import { db, type Person, type Settlement, type Transaction } from '../db/db'
import { todayISO } from './dates'

// Positive result = B owes A. Negative = A owes B. (In cents.)
export function computeBalance(transactions: Transaction[], settlements: Settlement[]) {
  let balance = 0
  for (const t of transactions) {
    if (t.kind !== 'expense') continue
    if (t.paidBy === 'A') balance += t.shareB // A covered B's part
    else balance -= t.shareA // B covered A's part
  }
  for (const s of settlements) {
    // Paying back moves the balance toward zero.
    balance += s.from === 'A' ? s.amount : -s.amount
  }
  return balance
}

export function useSettleUp() {
  return useLiveQuery(async () => {
    const [transactions, settlements] = await Promise.all([
      db.transactions.toArray(),
      db.settlements.orderBy('date').reverse().toArray(),
    ])
    const balance = computeBalance(transactions, settlements)
    // Shared/covered expenses added since the last settle-up (to show what makes up the balance).
    const lastSettledAt = settlements.reduce((max, s) => Math.max(max, s.createdAt), 0)
    const owedSince = transactions
      .filter((t) => t.kind === 'expense' && t.createdAt > lastSettledAt && (t.paidBy === 'A' ? t.shareB : t.shareA) > 0)
      .sort((a, b) => b.date.localeCompare(a.date) || b.createdAt - a.createdAt)
    return { balance, settlements, owedSince }
  })
}

// Records a payment of the full balance, so it becomes zero.
export async function markSettled(balance: number) {
  if (balance === 0) return
  const from: Person = balance > 0 ? 'B' : 'A'
  await db.settlements.add({
    date: todayISO(),
    amount: Math.abs(balance),
    from,
    to: from === 'A' ? 'B' : 'A',
    createdAt: Date.now(),
  })
}
