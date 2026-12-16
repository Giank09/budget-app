// Saving, changing and deleting transactions, plus the split math.
import { db, type Kind, type Person, type Split, type Transaction } from '../db/db'

// Works out how many cents belong to each person.
// customShareA is only used for the "custom" split.
export function computeShares(amount: number, split: Split, customShareA = 0) {
  switch (split) {
    case 'A':
      return { shareA: amount, shareB: 0 }
    case 'B':
      return { shareA: 0, shareB: amount }
    case 'ours': {
      // If the amount is odd (e.g. 1001 cents), person A gets the extra cent.
      const shareB = Math.floor(amount / 2)
      return { shareA: amount - shareB, shareB }
    }
    case 'custom': {
      const shareA = Math.min(Math.max(customShareA, 0), amount)
      return { shareA, shareB: amount - shareA }
    }
  }
}

export interface TransactionInput {
  id?: number // set when editing an existing transaction
  kind: Kind
  amount: number
  categoryId: number
  date: string
  note: string
  paidBy: Person
  split: Split
  customShareA?: number
}

export async function saveTransaction(input: TransactionInput) {
  const { shareA, shareB } = computeShares(input.amount, input.split, input.customShareA)
  const data = {
    kind: input.kind,
    amount: input.amount,
    categoryId: input.categoryId,
    date: input.date,
    note: input.note.trim(),
    paidBy: input.paidBy,
    split: input.split,
    shareA,
    shareB,
  }
  if (input.id) {
    const before = await db.transactions.get(input.id)
    await db.transactions.update(input.id, data)
    // A bank transaction moved to another category: remember it for next time ("Starbucks is always Eating Out").
    if (before?.bankMerchant && before.categoryId !== input.categoryId) await rememberCategory(before.bankMerchant, input.categoryId)
  } else {
    await db.transactions.add({ ...data, createdAt: Date.now() } as Transaction)
  }
  // Remember the last choices so the next quick add is even faster.
  localStorage.setItem('lastPaidBy', input.paidBy)
  localStorage.setItem('lastSplit', input.split === 'custom' ? 'ours' : input.split)
}

export function deleteTransaction(id: number) {
  return db.transactions.delete(id)
}

// Bank merchant names are compared in lowercase with single spaces.
export function merchantKey(name: string) {
  return name.toLowerCase().replace(/\s+/g, ' ').trim()
}

// Saves (or changes) the category remembered for a bank merchant.
export async function rememberCategory(merchant: string, categoryId: number) {
  const key = merchantKey(merchant)
  const existing = await db.merchantRules.where('key').equals(key).first()
  if (existing) await db.merchantRules.update(existing.id!, { categoryId })
  else await db.merchantRules.add({ key, categoryId })
}
