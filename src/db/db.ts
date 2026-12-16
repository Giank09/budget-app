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
  // Set when the transaction came from (or was matched to) a linked bank:
  bankTxnId?: string // Plaid's id for it, so the same charge is never added twice
  bankItemId?: number // which linked bank it came from
  bankMerchant?: string // the bank's merchant name, used to remember your category choices
  fromBank?: 1 // 1 = created by a bank sync (not typed by hand)
  createdAt: number
}

// One linked bank login (Plaid calls it an "Item"). The free Plaid plan allows 10 in total.
export interface BankAccount {
  id: string // Plaid's account id
  name: string
  mask?: string // last 4 digits
  type?: string
  include: boolean // false = transactions from this account are ignored (e.g. a savings account)
}

export interface BankItem {
  id?: number
  itemId: string // Plaid's id for this bank login
  institution: string // e.g. "Chase"
  lockedToken: string // the bank access key, encrypted by the server. Useless without the server.
  env: 'sandbox' | 'production' // sandbox = Plaid's fake test banks
  owner: Person // whose bank it is: transactions are "paid by" this person
  split: 'A' | 'B' | 'ours' // whose spending it counts as by default
  accounts: BankAccount[]
  cursor?: string // where the last sync stopped (Plaid's bookmark)
  status: 'ok' | 'reconnect' | 'error'
  statusMessage?: string
  lastSyncAt?: number
  createdAt: number
}

// "Starbucks is always Eating Out": remembered when you change a bank transaction's category.
export interface MerchantRule {
  id?: number
  key: string // the merchant name, lowercased
  categoryId: number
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
  bankItems: EntityTable<BankItem, 'id'>
  merchantRules: EntityTable<MerchantRule, 'id'>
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

// Version 2 (Phase 7): linked banks. Existing data is kept as it is.
db.version(2).stores({
  transactions: '++id, date, categoryId, kind, paidBy, recurringId, bankTxnId',
  bankItems: '++id, itemId',
  merchantRules: '++id, &key',
})
