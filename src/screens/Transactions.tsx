// Transactions tab: everything you've logged, grouped by day,
// with search and filters for month, person and category.
import { useLiveQuery } from 'dexie-react-hooks'
import { useMemo, useState } from 'react'
import TransactionRow from '../components/TransactionRow'
import { Card, ScreenHeader } from '../components/ui'
import { db, type Transaction } from '../db/db'
import { friendlyDate, monthLabel, monthOf, todayISO } from '../lib/dates'
import { formatMoney } from '../lib/money'
import { useQuickAdd } from '../lib/quickAdd'
import { useSettings } from '../lib/useSettings'

const selectClass = 'rounded-xl bg-white px-3 py-2 text-sm shadow-sm dark:bg-slate-900'

export default function Transactions() {
  const settings = useSettings()
  const openQuickAdd = useQuickAdd()
  const transactions = useLiveQuery(() => db.transactions.orderBy('date').reverse().toArray())
  const categories = useLiveQuery(() => db.categories.orderBy('order').toArray())

  // Filters ("all" means no filter)
  const [search, setSearch] = useState('')
  const [month, setMonth] = useState(monthOf(todayISO()))
  const [person, setPerson] = useState<'all' | 'A' | 'B'>('all')
  const [categoryId, setCategoryId] = useState<'all' | number>('all')
  const [whose, setWhose] = useState<'all' | 'A' | 'B' | 'ours'>('all')

  const categoryById = useMemo(() => new Map(categories?.map((c) => [c.id!, c])), [categories])

  // Months that have transactions, plus this month, newest first.
  const months = useMemo(() => {
    const set = new Set([monthOf(todayISO()), ...(transactions ?? []).map((t) => monthOf(t.date))])
    return [...set].sort().reverse()
  }, [transactions])

  // Apply all filters.
  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase()
    return (transactions ?? []).filter((t) => {
      if (month !== 'all' && monthOf(t.date) !== month) return false
      if (person !== 'all' && t.paidBy !== person) return false
      if (categoryId !== 'all' && t.categoryId !== categoryId) return false
      // "ours" includes custom splits, since both people have a part
      if (whose !== 'all' && (whose === 'ours' ? t.split !== 'ours' && t.split !== 'custom' : t.split !== whose)) return false
      if (q) {
        const cat = categoryById.get(t.categoryId)?.name ?? ''
        const text = `${t.note} ${cat} ${(t.amount / 100).toFixed(2)}`.toLowerCase()
        if (!text.includes(q)) return false
      }
      return true
    })
  }, [transactions, search, month, person, categoryId, whose, categoryById])

  // Group by date: [["2026-12-16", [tx, tx]], ["2026-12-15", [tx]]]
  const groups = useMemo(() => {
    const map = new Map<string, Transaction[]>()
    for (const t of filtered) map.set(t.date, [...(map.get(t.date) ?? []), t])
    // Within a day, show the newest-added first.
    return [...map.entries()].map(([d, list]) => [d, list.sort((a, b) => b.createdAt - a.createdAt)] as const)
  }, [filtered])

  if (!settings || !transactions) return null

  const spent = filtered.filter((t) => t.kind === 'expense').reduce((s, t) => s + t.amount, 0)
  const earned = filtered.filter((t) => t.kind === 'income').reduce((s, t) => s + t.amount, 0)

  return (
    <>
      <ScreenHeader title="Transactions" />

      {/* Search and filters */}
      <input
        type="search"
        value={search}
        onChange={(e) => setSearch(e.target.value)}
        placeholder="Search notes, categories, amounts…"
        className="mb-3 w-full rounded-2xl bg-white px-4 py-3 shadow-sm outline-none focus:ring-2 focus:ring-indigo-300 dark:bg-slate-900"
      />
      <div className="mb-4 flex flex-wrap gap-2">
        <select className={selectClass} value={month} onChange={(e) => setMonth(e.target.value)}>
          {months.map((m) => <option key={m} value={m}>{monthLabel(m)}</option>)}
          <option value="all">All months</option>
        </select>
        <select className={selectClass} value={person} onChange={(e) => setPerson(e.target.value as 'all' | 'A' | 'B')}>
          <option value="all">Anyone paid</option>
          <option value="A">{settings.personA} paid</option>
          <option value="B">{settings.personB} paid</option>
        </select>
        <select className={selectClass} value={whose} onChange={(e) => setWhose(e.target.value as 'all' | 'A' | 'B' | 'ours')}>
          <option value="all">Anyone's</option>
          <option value="A">{settings.personA}'s only</option>
          <option value="B">{settings.personB}'s only</option>
          <option value="ours">Ours (shared)</option>
        </select>
        <select className={selectClass} value={categoryId} onChange={(e) => setCategoryId(e.target.value === 'all' ? 'all' : Number(e.target.value))}>
          <option value="all">All categories</option>
          {categories?.map((c) => <option key={c.id} value={c.id}>{c.icon} {c.name}</option>)}
        </select>
      </div>

      {/* Totals for what's shown */}
      <div className="mb-4 flex gap-3 text-sm">
        <span className="rounded-full bg-white px-3 py-1 shadow-sm dark:bg-slate-900">Spent <b>{formatMoney(spent, settings.currency)}</b></span>
        {earned > 0 && (
          <span className="rounded-full bg-white px-3 py-1 shadow-sm dark:bg-slate-900">Income <b className="text-emerald-600 dark:text-emerald-400">{formatMoney(earned, settings.currency)}</b></span>
        )}
      </div>

      {groups.length === 0 ? (
        <Card className="text-center text-slate-500 dark:text-slate-400">
          <div className="mb-2 text-4xl">🧾</div>
          {transactions.length === 0 ? 'No transactions yet. Tap + to add your first one.' : 'Nothing matches these filters.'}
        </Card>
      ) : (
        <div className="space-y-5">
          {groups.map(([date, list]) => {
            const dayTotal = list.reduce((s, t) => s + (t.kind === 'expense' ? t.amount : 0), 0)
            return (
              <section key={date}>
                <div className="mb-2 flex justify-between px-2 text-sm font-semibold text-slate-500 dark:text-slate-400">
                  <span>{friendlyDate(date)}</span>
                  {dayTotal > 0 && <span>{formatMoney(dayTotal, settings.currency)}</span>}
                </div>
                <div className="divide-y divide-slate-100 overflow-hidden rounded-3xl shadow-sm dark:divide-slate-800">
                  {list.map((t) => (
                    <TransactionRow key={t.id} tx={t} category={categoryById.get(t.categoryId)} settings={settings} onEdit={() => openQuickAdd(t)} />
                  ))}
                </div>
              </section>
            )
          })}
        </div>
      )}

      {/* Little hint for touch screens */}
      {transactions.length > 0 && (
        <p className="mt-6 text-center text-xs text-slate-400 pointer-fine:hidden">Tip: swipe a transaction left to edit or delete it.</p>
      )}
    </>
  )
}
