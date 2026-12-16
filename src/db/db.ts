// The local database. Everything is saved in the browser's built-in storage
// (called IndexedDB) on this device only. Dexie is a helper that makes it easy to use.
import Dexie, { type EntityTable } from 'dexie'

// "A" is the first person entered at setup, "B" is the second.
export type Person = 'A' | 'B'

// Who a transaction belongs to: one person, both 50/50, or a custom split.
export type Split = 'A' | 'B' | 'ours' | 'custom'

export type Kind = 'expense' | 'income'

// All money is stored in CENTS (whole numbers) so totals never get rounding errors.
// Example: $12.50 is stored as 1250.

export interface Settings {
  id: 'app' // there is only ever one settings row
  personA: string
  personB: string
  currency: string // e.g. "USD"
  theme: 'system' | 'light' | 'dark'
  lastBackupAt?: number // time of the last backup (used for the 30-day reminder)
  createdAt: number
}

export interface Category {
  id?: number
  name: string
  icon: string // an emoji, e.g. "🛒"
  color: string // a hex color, e.g. "#22c55e"
  budget: number // monthly budget in cents (0 = no budget)
  kind: Kind
  order: number // position in lists
  archived: 0 | 1 // hidden categories keep their old transactions
}

export interface Transaction {
  id?: number
  kind: Kind
  amount: number // cents, always positive
  categoryId: number
  date: string // "YYYY-MM-DD"
  note: string
  paidBy: Person
  split: Split
  shareA: number // cents that belong to person A
  shareB: number // cents that belong to person B
  recurringId?: number // set when it was added automatically by a recurring bill
  createdAt: number
}

export interface Recurring {
  id?: number
  name: string
  kind: Kind
  amount: number
  categoryId: number
  paidBy: Person
  split: Split
  shareA: number
  shareB: number
  dayOfMonth: number // 1–28
  active: 0 | 1
  lastAddedMonth?: string // "YYYY-MM", so we never add the same bill twice
}

export interface Goal {
  id?: number
  name: string
  icon: string
  target: number // cents
  saved: number // cents
  targetDate: string // "YYYY-MM-DD"
  createdAt: number
}

export interface Settlement {
  id?: number
  date: string
  amount: number
  from: Person // who paid back
  to: Person
  createdAt: number
}

// The database itself. The strings list which fields we can search/sort by quickly.
export const db = new Dexie('our-budget') as Dexie & {
  settings: EntityTable<Settings, 'id'>
  categories: EntityTable<Category, 'id'>
  transactions: EntityTable<Transaction, 'id'>
  recurring: EntityTable<Recurring, 'id'>
  goals: EntityTable<Goal, 'id'>
  settlements: EntityTable<Settlement, 'id'>
}

db.version(1).stores({
  settings: 'id',
  categories: '++id, kind, order',
  transactions: '++id, date, categoryId, kind, paidBy, recurringId',
  recurring: '++id',
  goals: '++id',
  settlements: '++id, date',
})
