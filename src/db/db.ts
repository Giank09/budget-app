// The local database. Everything is saved in the browser's built-in storage
// (called IndexedDB) on this device only. Dexie is a helper that makes it easy to use.
import Dexie, { type EntityTable } from 'dexie'
import { syncMiddleware, upgradeToSync } from './syncMiddleware'

// "A" is the first person entered at setup, "B" is the second.
export type Person = 'A' | 'B'

// Who a transaction belongs to: one person, both 50/50, or a custom split.
export type Split = 'A' | 'B' | 'ours' | 'custom'

export type Kind = 'expense' | 'income'

// Fields used to keep two phones in sync (see src/lib/sync.ts). They're filled in
// automatically whenever something is saved; the rest of the app can ignore them.
export interface Synced {
  uid?: string // the same on both phones (the "id" numbers can differ between phones)
  updatedAt?: number // when it was last changed: the newest change wins
  dirty?: 0 | 1 // 1 = changed on this phone and not sent to the other phone yet
}

// One record that was deleted, remembered so the other phone deletes it too.
export interface Tombstone {
  key: string // "table:uid"
  table: string
  uid: string
  at: number // when it was deleted
  pushed: 0 | 1 // 1 = the other phone has been told
}

// All money is stored in CENTS (whole numbers) so totals never get rounding errors.
// Example: $12.50 is stored as 1250.

export interface Settings extends Synced {
  id: 'app' // there is only ever one settings row
  personA: string
  personB: string
  currency: string // e.g. "USD"
  theme: 'system' | 'light' | 'dark'
  lastBackupAt?: number // time of the last backup (used for the 30-day reminder)
  billAlertDays?: number // warn about bills this many days before they're due (default 3). This phone only.
  debtExtra?: number // extra cents a month put toward debts on the Debt payoff screen (shared)
  debtStrategy?: 'avalanche' | 'snowball' // which debt gets the extra money first (shared)
  createdAt: number
}

export interface Category extends Synced {
  id?: number
  name: string
  icon: string // an emoji, e.g. "🛒"
  color: string // a hex color, e.g. "#22c55e"
  budget: number // monthly budget in cents (0 = no budget)
  kind: Kind
  order: number // position in lists
  archived: 0 | 1 // hidden categories keep their old transactions
}

export interface Transaction extends Synced {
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

export interface BankItem extends Synced {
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
export interface MerchantRule extends Synced {
  id?: number
  key: string // the merchant name, lowercased
  categoryId: number
}

export interface Recurring extends Synced {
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

export interface Goal extends Synced {
  id?: number
  name: string
  icon: string
  target: number // cents
  saved: number // cents
  targetDate: string // "YYYY-MM-DD"
  createdAt: number
}

export interface Settlement extends Synced {
  id?: number
  date: string
  amount: number
  from: Person // who paid back
  to: Person
  createdAt: number
}

// A shopping list for one store (e.g. Aldi). When you press "Buy", one expense is added
// for the total and the list moves to "Past trips".
export interface GroceryList extends Synced {
  id?: number
  store: string // "Aldi", "Sam's Club", or any name you type
  status: 'open' | 'bought'
  boughtDate?: string // "YYYY-MM-DD", the day you pressed Buy
  total?: number // cents actually paid (the receipt total entered when buying)
  transactionId?: number // the expense that "Buy" added
  createdAt: number
}

// One thing on a grocery list. The price is for ONE of it; the line total is price × quantity.
export interface GroceryItem extends Synced {
  id?: number
  listId: number
  name: string
  qty: number
  price: number // cents for one
  inCart: 0 | 1 // ticked off while shopping
  createdAt: number
}

// One source of money coming in each month (a paycheck, a side job...), for the Income screen.
// "amount" is what ONE payment is; "every" says how often it comes, so the app can work out
// the monthly total (e.g. $1,000 every 2 weeks is about $2,166.67 a month).
export type PayEvery = 'month' | 'twice' | '2weeks' | 'week'
export interface Income extends Synced {
  id?: number
  name: string // e.g. "Paycheck", "Tutoring"
  person: 'A' | 'B' | 'ours' // whose income it is ("ours" = shared, like rent from a roommate)
  amount: number // cents for one payment
  every: PayEvery
  categoryId: number // the income category used when you tap "Got paid" (e.g. Salary)
  order: number
  createdAt: number
}

// A credit card or loan for the Debt payoff screen. The balance is updated by hand
// (from your statement) or with "Made a payment".
export interface Debt extends Synced {
  id?: number
  name: string // e.g. "Chase Sapphire", "Car loan"
  kind: 'card' | 'loan'
  owner: 'A' | 'B' | 'ours'
  balance: number // cents owed right now
  apr: number // yearly interest rate in percent, e.g. 24.99
  payment: number // cents you plan to pay each month
  dueDay?: number // 1–31: the day the payment is due (used for bill alerts)
  order: number
  createdAt: number
}

// A repeating charge you told the Subscription finder to stop showing.
export interface IgnoredCharge extends Synced {
  id?: number
  key: string // the cleaned-up merchant name (see src/lib/subscriptions.ts)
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
  groceryLists: EntityTable<GroceryList, 'id'>
  groceryItems: EntityTable<GroceryItem, 'id'>
  incomes: EntityTable<Income, 'id'>
  debts: EntityTable<Debt, 'id'>
  ignoredCharges: EntityTable<IgnoredCharge, 'id'>
  tombstones: EntityTable<Tombstone, 'key'>
}

// Stamps every change with uid/updatedAt so it can be sent to the other phone.
db.use(syncMiddleware)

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

// Version 3: syncing between two phones. Every record gets a "uid" that is the same on both
// phones. Nothing is removed or changed otherwise. Categories, bills and bank links get a uid
// made from their name, so the same category on both phones becomes one when sync is turned on.
db.version(3)
  .stores({
    settings: 'id, uid',
    categories: '++id, kind, order, uid',
    transactions: '++id, date, categoryId, kind, paidBy, recurringId, bankTxnId, uid',
    recurring: '++id, uid',
    goals: '++id, uid',
    settlements: '++id, date, uid',
    bankItems: '++id, itemId, uid',
    merchantRules: '++id, &key, uid',
    tombstones: 'key, pushed',
  })
  .upgrade(upgradeToSync)

// Version 4: grocery lists. Two new tables; nothing else changes.
db.version(4).stores({
  groceryLists: '++id, status, uid',
  groceryItems: '++id, listId, uid',
})

// Version 5: monthly income. One new table; nothing else changes.
db.version(5).stores({
  incomes: '++id, order, uid',
})

// Version 6: debt payoff and the subscription finder. Two new tables; nothing else changes.
db.version(6).stores({
  debts: '++id, order, uid',
  ignoredCharges: '++id, &key, uid',
})
