// Example categories added on first launch so the app isn't empty.
// You can change budgets later. Budgets are in cents (50000 = 500.00).
import { db, type Category } from './db'

const starter: Omit<Category, 'id' | 'order' | 'archived'>[] = [
  { name: 'Rent', icon: '🏠', color: '#6366f1', budget: 150000, kind: 'expense' },
  { name: 'Groceries', icon: '🛒', color: '#22c55e', budget: 50000, kind: 'expense' },
  { name: 'Eating Out', icon: '🍔', color: '#f97316', budget: 25000, kind: 'expense' },
  { name: 'Gas', icon: '⛽', color: '#eab308', budget: 15000, kind: 'expense' },
  { name: 'Utilities', icon: '💡', color: '#06b6d4', budget: 20000, kind: 'expense' },
  { name: 'Subscriptions', icon: '📺', color: '#a855f7', budget: 6000, kind: 'expense' },
  { name: 'Fun', icon: '🎉', color: '#ec4899', budget: 15000, kind: 'expense' },
  { name: 'Health', icon: '💊', color: '#14b8a6', budget: 10000, kind: 'expense' },
  { name: 'Shopping', icon: '🛍️', color: '#f43f5e', budget: 15000, kind: 'expense' },
  { name: 'Other', icon: '📦', color: '#64748b', budget: 0, kind: 'expense' },
  { name: 'Salary', icon: '💼', color: '#10b981', budget: 0, kind: 'income' },
  { name: 'Other Income', icon: '💰', color: '#84cc16', budget: 0, kind: 'income' },
]

export async function seedCategories() {
  // Only add them if there are no categories yet.
  if ((await db.categories.count()) > 0) return
  await db.categories.bulkAdd(starter.map((c, i) => ({ ...c, order: i, archived: 0 as const })))
}
