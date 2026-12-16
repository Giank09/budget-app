// Grocery lists: making lists, remembering prices, and the "Buy" button.
import { db, type GroceryItem, type GroceryList, type Person, type Split, type Transaction } from '../db/db'
import { computeShares } from './transactions'

// The stores you shop at most. Any other name can be typed in too.
export const STORES = [
  { name: 'Aldi', emoji: '🛒', color: 'bg-teal/30 dark:bg-teal/25' },
  { name: "Sam's Club", emoji: '📦', color: 'bg-coral/30 dark:bg-coral/25' },
]
const OTHER_STORE = { emoji: '🧺', color: 'bg-honey/40 dark:bg-honey/25' }

export function storeStyle(store: string) {
  return STORES.find((s) => s.name.toLowerCase() === store.toLowerCase()) ?? OTHER_STORE
}

// Item names are compared in lowercase with single spaces ("Eggs " = "eggs").
export const itemKey = (name: string) => name.toLowerCase().replace(/\s+/g, ' ').trim()

export const lineTotal = (i: Pick<GroceryItem, 'qty' | 'price'>) => Math.round(i.qty * i.price)
export const listTotal = (items: Pick<GroceryItem, 'qty' | 'price'>[]) => items.reduce((s, i) => s + lineTotal(i), 0)

export async function createList(store: string) {
  return (await db.groceryLists.add({ store: store.trim(), status: 'open', createdAt: Date.now() } as GroceryList)) as number
}

// Everything you've ever put on a list at this store, newest price first, so the app can
// suggest names and fill in the price you paid last time.
export interface KnownItem {
  name: string
  price: number
}
export async function knownItems(store: string): Promise<Map<string, KnownItem>> {
  const lists = await db.groceryLists.toArray()
  const storeOf = new Map(lists.map((l) => [l.id, itemKey(l.store)]))
  const here = itemKey(store)
  const items = (await db.groceryItems.toArray()).sort((a, b) => (b.updatedAt ?? b.createdAt) - (a.updatedAt ?? a.createdAt))
  const sameStore = new Map<string, KnownItem>()
  const anyStore = new Map<string, KnownItem>()
  for (const i of items) {
    const k = itemKey(i.name)
    if (!k) continue
    const target = storeOf.get(i.listId) === here ? sameStore : anyStore
    const known = target.get(k)
    // Keep the newest name spelling, and the newest price that isn't 0.
    if (!known) target.set(k, { name: i.name.trim(), price: i.price })
    else if (!known.price && i.price) known.price = i.price
  }
  // This store's prices win; items only bought elsewhere are still suggested (with that price).
  for (const [k, v] of anyStore) if (!sameStore.has(k)) sameStore.set(k, v)
  return sameStore
}

export async function addItem(listId: number, name: string, qty: number, price: number) {
  const key = itemKey(name)
  // Already on the list? Add to its quantity instead of a second line.
  const existing = (await db.groceryItems.where('listId').equals(listId).toArray()).find((i) => itemKey(i.name) === key)
  if (existing) {
    await db.groceryItems.update(existing.id!, { qty: existing.qty + qty, price: price || existing.price })
    return
  }
  await db.groceryItems.add({ listId, name: name.trim(), qty, price, inCart: 0, createdAt: Date.now() } as GroceryItem)
}

export async function deleteList(listId: number) {
  await db.transaction('rw', [db.groceryLists, db.groceryItems], async () => {
    await db.groceryItems.where('listId').equals(listId).delete()
    await db.groceryLists.delete(listId)
  })
}

export interface BuyInput {
  amount: number // cents
  categoryId: number
  date: string
  paidBy: Person
  split: Split
}

// The "Buy" button: adds ONE expense for the whole trip and moves the list to "Past trips".
export async function buyList(list: GroceryList, input: BuyInput) {
  const { shareA, shareB } = computeShares(input.amount, input.split)
  await db.transaction('rw', [db.transactions, db.groceryLists], async () => {
    const transactionId = (await db.transactions.add({
      kind: 'expense',
      amount: input.amount,
      categoryId: input.categoryId,
      date: input.date,
      note: `${list.store} groceries`,
      paidBy: input.paidBy,
      split: input.split,
      shareA,
      shareB,
      createdAt: Date.now(),
    } as Transaction)) as number
    await db.groceryLists.update(list.id!, { status: 'bought', boughtDate: input.date, total: input.amount, transactionId })
  })
  localStorage.setItem('lastPaidBy', input.paidBy)
}

// Pressed Buy by mistake: remove the expense and put the list back.
export async function undoBuy(list: GroceryList) {
  await db.transaction('rw', [db.transactions, db.groceryLists], async () => {
    if (list.transactionId) await db.transactions.delete(list.transactionId)
    await db.groceryLists.update(list.id!, { status: 'open', boughtDate: undefined, total: undefined, transactionId: undefined })
  })
}

// "Shop again": a new list for the same store with the same items (nothing ticked off).
export async function copyList(list: GroceryList) {
  const items = await db.groceryItems.where('listId').equals(list.id!).toArray()
  return db.transaction('rw', [db.groceryLists, db.groceryItems], async () => {
    const id = await createList(list.store)
    const now = Date.now()
    await db.groceryItems.bulkAdd(
      items.map((i, n) => ({ listId: id, name: i.name, qty: i.qty, price: i.price, inCart: 0 as const, createdAt: now + n })),
    )
    return id
  })
}
