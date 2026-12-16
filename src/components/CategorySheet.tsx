// A pop-up form to add a new category or change an existing one
// (name, emoji icon, color, monthly budget).
import { useState } from 'react'
import { db, type Category, type Kind } from '../db/db'
import { currencySymbol, toCents } from '../lib/money'
import { useSettings } from '../lib/useSettings'
import { inputClass, primaryButton } from './ui'

const ICONS = ['🏠', '🛒', '🍔', '⛽', '💡', '📺', '🎉', '💊', '🛍️', '📦', '🚗', '✈️', '🐶', '👶', '🎁', '📚', '💪', '☕', '🍺', '📱', '💇', '🧾', '💼', '💰']
const COLORS = ['#6366f1', '#22c55e', '#f97316', '#eab308', '#06b6d4', '#a855f7', '#ec4899', '#14b8a6', '#f43f5e', '#64748b', '#84cc16', '#0ea5e9']

export default function CategorySheet({ category, kind = 'expense', onClose }: {
  category?: Category // missing = create a new one
  kind?: Kind
  onClose: () => void
}) {
  const settings = useSettings()
  const [name, setName] = useState(category?.name ?? '')
  const [icon, setIcon] = useState(category?.icon ?? '📦')
  const [color, setColor] = useState(category?.color ?? COLORS[0])
  const [budgetText, setBudgetText] = useState(category?.budget ? String(category.budget / 100) : '')
  const isExpense = (category?.kind ?? kind) === 'expense'

  async function save() {
    if (!name.trim()) return
    const data = { name: name.trim(), icon, color, budget: isExpense ? toCents(budgetText) : 0 }
    if (category?.id) {
      await db.categories.update(category.id, data)
    } else {
      const order = await db.categories.count()
      await db.categories.add({ ...data, kind, order, archived: 0 })
    }
    onClose()
  }

  // Categories with transactions are hidden ("archived") instead of deleted,
  // so old transactions keep their category.
  async function remove() {
    if (!category?.id) return
    const used = await db.transactions.where('categoryId').equals(category.id).count()
    const message = used
      ? `"${category.name}" has ${used} transaction(s). It will be hidden from lists, and its old transactions stay. Continue?`
      : `Delete "${category.name}"?`
    if (!confirm(message)) return
    if (used) await db.categories.update(category.id, { archived: 1 })
    else await db.categories.delete(category.id)
    onClose()
  }

  return (
    <div className="animate-fade-in fixed inset-0 z-50 flex items-end justify-center bg-black/40 lg:items-center" onClick={onClose}>
      <div
        className="animate-slide-up pb-safe max-h-[95%] w-full max-w-lg space-y-4 overflow-y-auto rounded-t-3xl bg-white p-5 lg:rounded-3xl dark:bg-slate-900"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-center justify-between">
          <h2 className="text-xl font-bold">{category ? 'Edit category' : 'New category'}</h2>
          <button onClick={onClose} className="text-sm font-medium text-slate-500">Cancel</button>
        </div>

        <div className="flex items-center gap-3">
          <span className="grid h-14 w-14 shrink-0 place-items-center rounded-2xl text-3xl" style={{ background: color + '22' }}>{icon}</span>
          <input className={inputClass} value={name} onChange={(e) => setName(e.target.value)} placeholder="Category name" autoFocus={!category} />
        </div>

        {isExpense && (
          <label className="block">
            <span className="mb-1 block text-sm font-medium">Monthly budget ({currencySymbol(settings?.currency ?? 'USD')})</span>
            <input className={inputClass} inputMode="decimal" value={budgetText} onChange={(e) => setBudgetText(e.target.value)} placeholder="0 = no budget" />
          </label>
        )}

        <div>
          <span className="mb-1 block text-sm font-medium">Icon</span>
          <div className="grid grid-cols-8 gap-1">
            {ICONS.map((i) => (
              <button key={i} onClick={() => setIcon(i)} className={`rounded-xl py-1.5 text-2xl ${icon === i ? 'bg-indigo-100 dark:bg-indigo-950' : ''}`}>{i}</button>
            ))}
          </div>
        </div>

        <div>
          <span className="mb-1 block text-sm font-medium">Color</span>
          <div className="flex flex-wrap gap-2">
            {COLORS.map((c) => (
              <button
                key={c}
                aria-label={c}
                onClick={() => setColor(c)}
                className={`h-9 w-9 rounded-full ${color === c ? 'ring-4 ring-offset-2 ring-offset-white dark:ring-offset-slate-900' : ''}`}
                style={{ background: c, ['--tw-ring-color' as string]: c }}
              />
            ))}
          </div>
        </div>

        <div className="flex gap-2 pb-2">
          {category && (
            <button onClick={remove} className="rounded-2xl bg-red-50 px-5 font-semibold text-red-600 dark:bg-red-950 dark:text-red-400">Delete</button>
          )}
          <button className={primaryButton} disabled={!name.trim()} onClick={save}>Save</button>
        </div>
      </div>
    </div>
  )
}
