// Recurring bills: each one is added as a normal transaction once a month,
// on its day of the month. This runs when the app opens (and when you come back to it).
// If the app wasn't opened for a while, it catches up on missed months (up to 12).
import { db, type Recurring } from '../db/db'
import { shiftMonth } from './budget'
import { monthOf, todayISO } from './dates'

export async function runRecurringBills() {
  const today = todayISO()
  const thisMonth = monthOf(today)
  const dayToday = Number(today.slice(8))

  // A database "transaction" makes this all-or-nothing, and stops two copies of this
  // code (e.g. two open tabs) from adding the same bill twice.
  await db.transaction('rw', db.recurring, db.transactions, async () => {
    const bills = await db.recurring.toArray()
    for (const bill of bills) {
      if (!bill.active || !bill.id) continue
      // Start with the month after the last one we added.
      let month = bill.lastAddedMonth ? shiftMonth(bill.lastAddedMonth, 1) : thisMonth
      let lastAdded = bill.lastAddedMonth
      for (let i = 0; i < 12 && month <= thisMonth; i++) {
        // This month's bill only goes in once its day has arrived.
        if (month === thisMonth && bill.dayOfMonth > dayToday) break
        const date = `${month}-${String(bill.dayOfMonth).padStart(2, '0')}`
        // Same uid on both phones, so if both phones add this month's bill it only counts once.
        const uid = bill.uid ? `rec:${bill.uid}:${month}` : undefined
        if (uid && (await db.transactions.where('uid').equals(uid).count())) {
          lastAdded = month
          month = shiftMonth(month, 1)
          continue
        }
        await db.transactions.add({
          uid,
          kind: bill.kind,
          amount: bill.amount,
          categoryId: bill.categoryId,
          date,
          note: bill.name,
          paidBy: bill.paidBy,
          split: bill.split,
          shareA: bill.shareA,
          shareB: bill.shareB,
          recurringId: bill.id,
          createdAt: Date.now(),
        })
        lastAdded = month
        month = shiftMonth(month, 1)
      }
      if (lastAdded !== bill.lastAddedMonth) await db.recurring.update(bill.id, { lastAddedMonth: lastAdded })
    }
  })
}

// When will this bill be added next? Returns "YYYY-MM-DD".
export function nextDueDate(bill: Recurring) {
  const thisMonth = monthOf(todayISO())
  let month = bill.lastAddedMonth ? shiftMonth(bill.lastAddedMonth, 1) : thisMonth
  if (month < thisMonth) month = thisMonth
  return `${month}-${String(bill.dayOfMonth).padStart(2, '0')}`
}
