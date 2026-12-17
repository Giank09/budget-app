// Form to add or edit a recurring bill (rent, phone, subscriptions...).
import { useLiveQuery } from 'dexie-react-hooks'
import { useState } from 'react'
import { db, type Kind, type Person, type Recurring, type Split } from '../db/db'
import { shiftMonth } from '../lib/budget'
import { monthOf, todayISO } from '../lib/dates'
import { toCents } from '../lib/money'
import { runRecurringBills } from '../lib/recurring'
import { computeShares } from '../lib/transactions'
import { useSettings } from '../lib/useSettings'
import { Field, inputClass, primaryButton, Segmented, Sheet } from './ui'

// "preset" fills in a new bill (used by the Subscription finder's "Make it a bill").
export type RecurringPreset = Partial<Pick<Recurring, 'name' | 'amount' | 'categoryId' | 'paidBy' | 'split' | 'shareA' | 'dayOfMonth'>>

export default function RecurringSheet({ bill, preset, onClose, onSaved }: { bill?: Recurring; preset?: RecurringPreset; onClose: () => void; onSaved?: () => void }) {
  const settings = useSettings()
  const categories = useLiveQuery(() => db.categories.orderBy('order').filter((c) => !c.archived).toArray())
  const start = bill ?? preset
  const [name, setName] = useState(start?.name ?? '')
  const [kind, setKind] = useState<Kind>(bill?.kind ?? 'expense')
  const [amountText, setAmountText] = useState(start?.amount ? String(start.amount / 100) : '')
  const [categoryId, setCategoryId] = useState<number | undefined>(start?.categoryId)
  const [paidBy, setPaidBy] = useState<Person>(start?.paidBy ?? 'A')
  const [split, setSplit] = useState<Split>(start?.split ?? 'ours')
  const [customAText, setCustomAText] = useState(start?.split === 'custom' && start.shareA !== undefined ? String(start.shareA / 100) : '')
  const [day, setDay] = useState(start?.dayOfMonth ?? Math.min(Number(todayISO().slice(8)), 28))
  const [active, setActive] = useState(bill ? bill.active === 1 : true)
  // For a new bill whose day has already passed this month: add this month's now?
  const [includeThisMonth, setIncludeThisMonth] = useState(false)

  if (!settings) return null
  const amount = toCents(amountText)
  const options = categories?.filter((c) => c.kind === kind) ?? []
  const canSave = name.trim() && amount > 0 && options.some((c) => c.id === categoryId)
  const dayPassed = day <= Number(todayISO().slice(8))

  async function save() {
    if (!canSave) return
    const shares = computeShares(amount, split, toCents(customAText))
    const data = { name: name.trim(), kind, amount, categoryId: categoryId!, paidBy, split, ...shares, dayOfMonth: day, active: (active ? 1 : 0) as 0 | 1 }
    if (bill?.id) {
      await db.recurring.update(bill.id, data)
    } else {
      // "lastAddedMonth" tells the app which months are already done.
      const thisMonth = monthOf(todayISO())
      const lastAddedMonth = dayPassed && !includeThisMonth ? thisMonth : shiftMonth(thisMonth, -1)
      await db.recurring.add({ ...data, lastAddedMonth })
    }
    await runRecurringBills()
    onSaved?.()
    onClose()
  }

  async function remove() {
    if (bill?.id && confirm(`Delete "${bill.name}"? Transactions it already added stay.`)) {
      await db.recurring.delete(bill.id)
      onClose()
    }
  }

  const names = { A: settings.personA, B: settings.personB }
  return (
    <Sheet title={bill ? 'Edit recurring bill' : 'New recurring bill'} onClose={onClose}>
      <Segmented value={kind} onChange={(k) => { setKind(k); setCategoryId(undefined) }} options={[{ value: 'expense', label: 'Bill / expense' }, { value: 'income', label: 'Income' }]} full />
      <Field label="Name">
        <input className={inputClass} value={name} onChange={(e) => setName(e.target.value)} placeholder="e.g. Rent, Netflix, Phone" />
      </Field>
      <div className="grid grid-cols-2 gap-3">
        <Field label="Amount">
          <input className={inputClass} inputMode="decimal" value={amountText} onChange={(e) => setAmountText(e.target.value)} placeholder="0.00" />
        </Field>
        <Field label="Day of month (1–28)">
          <select className={inputClass} value={day} onChange={(e) => setDay(Number(e.target.value))}>
            {Array.from({ length: 28 }, (_, i) => i + 1).map((d) => <option key={d} value={d}>{d}</option>)}
          </select>
        </Field>
      </div>
      <Field label="Category">
        <select className={inputClass} value={categoryId ?? ''} onChange={(e) => setCategoryId(Number(e.target.value))}>
          <option value="" disabled>Choose…</option>
          {options.map((c) => <option key={c.id} value={c.id}>{c.icon} {c.name}</option>)}
        </select>
      </Field>
      <Field label={kind === 'expense' ? 'Paid by' : 'Received by'}>
        <Segmented value={paidBy} onChange={setPaidBy} options={[{ value: 'A', label: names.A }, { value: 'B', label: names.B }]} full />
      </Field>
      <Field label="Whose is it?">
        <Segmented value={split} onChange={setSplit} options={[{ value: 'A', label: names.A }, { value: 'B', label: names.B }, { value: 'ours', label: 'Ours' }, { value: 'custom', label: 'Custom' }]} full />
      </Field>
      {split === 'custom' && (
        <Field label={`${names.A}'s part (the rest is ${names.B}'s)`}>
          <input className={inputClass} inputMode="decimal" value={customAText} onChange={(e) => setCustomAText(e.target.value)} placeholder="0.00" />
        </Field>
      )}
      {!bill && dayPassed && (
        <label className="flex items-center gap-3 text-sm">
          <input type="checkbox" className="h-5 w-5 accent-indigo-600" checked={includeThisMonth} onChange={(e) => setIncludeThisMonth(e.target.checked)} />
          Day {day} has already passed. Add this month's bill now too?
        </label>
      )}
      {bill && (
        <label className="flex items-center gap-3 text-sm">
          <input type="checkbox" className="h-5 w-5 accent-indigo-600" checked={active} onChange={(e) => setActive(e.target.checked)} />
          Active (uncheck to pause this bill)
        </label>
      )}
      <div className="flex gap-2 pb-2">
        {bill && <button onClick={remove} className="rounded-2xl bg-red-50 px-5 font-semibold text-red-600 dark:bg-red-950 dark:text-red-400">Delete</button>}
        <button className={primaryButton} disabled={!canSave} onClick={save}>Save</button>
      </div>
    </Sheet>
  )
}
