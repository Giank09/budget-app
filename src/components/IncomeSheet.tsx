// Forms for monthly income: add/edit an income source, and record a paycheck ("Got paid").
import { useLiveQuery } from 'dexie-react-hooks'
import { useState } from 'react'
import { db, type Income, type PayEvery } from '../db/db'
import { todayISO } from '../lib/dates'
import { EVERY_WORDS, monthlyAmount, PAY_EVERY, type Who } from '../lib/income'
import { formatMoney, toCents } from '../lib/money'
import { saveTransaction } from '../lib/transactions'
import { useSettings } from '../lib/useSettings'
import { Field, inputClass, primaryButton, Segmented, Sheet } from './ui'

export function IncomeSheet({ income, defaultPerson, onClose }: { income?: Income; defaultPerson?: Who; onClose: () => void }) {
  const settings = useSettings()
  const categories = useLiveQuery(() => db.categories.where('kind').equals('income').filter((c) => !c.archived).sortBy('order'))
  const [name, setName] = useState(income?.name ?? '')
  const [person, setPerson] = useState<Who>(income?.person ?? defaultPerson ?? 'A')
  const [amountText, setAmountText] = useState(income ? String(income.amount / 100) : '')
  const [every, setEvery] = useState<PayEvery>(income?.every ?? 'month')
  const [categoryId, setCategoryId] = useState<number | undefined>(income?.categoryId)

  if (!settings || !categories) return null
  // Default category: "Salary" if it exists, otherwise the first income category.
  const category = categoryId ?? (categories.find((c) => /salary/i.test(c.name)) ?? categories[0])?.id
  const amount = toCents(amountText)
  const canSave = name.trim() !== '' && amount > 0 && category !== undefined
  const money = (c: number) => formatMoney(c, settings.currency)

  async function save() {
    if (!canSave) return
    const data = { name: name.trim(), person, amount, every, categoryId: category! }
    if (income?.id) await db.incomes.update(income.id, data)
    else await db.incomes.add({ ...data, order: Date.now(), createdAt: Date.now() })
    onClose()
  }

  async function remove() {
    if (income?.id && confirm(`Remove "${income.name}" from your monthly income? Paychecks you already added stay.`)) {
      await db.incomes.delete(income.id)
      onClose()
    }
  }

  return (
    <Sheet title={income ? 'Edit income' : 'Add income'} onClose={onClose}>
      <Field label="Whose income">
        <Segmented
          full
          value={person}
          onChange={setPerson}
          options={[{ value: 'A', label: settings.personA }, { value: 'B', label: settings.personB }, { value: 'ours', label: 'Shared' }]}
        />
      </Field>
      <Field label="Name">
        <input className={inputClass} value={name} onChange={(e) => setName(e.target.value)} placeholder="e.g. Paycheck, Tutoring" />
      </Field>
      <Field label="Amount of one payment (after taxes)">
        <input className={inputClass} inputMode="decimal" value={amountText} onChange={(e) => setAmountText(e.target.value)} placeholder="0.00" />
      </Field>
      <Field label="How often">
        <select className={inputClass} value={every} onChange={(e) => setEvery(e.target.value as PayEvery)}>
          {PAY_EVERY.map((p) => (
            <option key={p.value} value={p.value}>{p.label}</option>
          ))}
        </select>
      </Field>
      {amount > 0 && every !== 'month' && (
        <p className="rounded-2xl bg-teal/20 px-4 py-3 text-sm">
          {money(amount)} {EVERY_WORDS[every]} is about <b>{money(monthlyAmount({ amount, every }))} a month</b>.
        </p>
      )}
      <Field label="Category (used when you tap “Got paid”)">
        <select className={inputClass} value={category ?? ''} onChange={(e) => setCategoryId(Number(e.target.value))}>
          {categories.map((c) => (
            <option key={c.id} value={c.id}>{c.icon} {c.name}</option>
          ))}
        </select>
      </Field>
      <div className="flex gap-2 pb-2">
        {income && <button onClick={remove} className="rounded-2xl bg-red-50 px-5 font-semibold text-red-600 dark:bg-red-950 dark:text-red-400">Delete</button>}
        <button className={primaryButton} disabled={!canSave} onClick={save}>Save</button>
      </div>
    </Sheet>
  )
}

// "Got paid": adds this paycheck as income in Transactions. The amount can be changed
// (paychecks often differ a little), and so can the date.
export function GotPaidSheet({ income, onClose }: { income: Income; onClose: () => void }) {
  const settings = useSettings()
  const [amountText, setAmountText] = useState(String(income.amount / 100))
  const [date, setDate] = useState(todayISO())
  const amount = toCents(amountText)

  async function save() {
    if (amount <= 0) return
    await saveTransaction({
      kind: 'income',
      amount,
      categoryId: income.categoryId,
      date,
      note: income.name,
      paidBy: income.person === 'B' ? 'B' : 'A',
      split: income.person,
    })
    onClose()
  }

  if (!settings) return null
  const whose = income.person === 'A' ? settings.personA : income.person === 'B' ? settings.personB : 'Shared'
  return (
    <Sheet title={`💵 ${income.name}`} onClose={onClose}>
      <p className="text-sm text-slate-500 dark:text-slate-400">
        Adds this payment to {whose}'s income in Transactions.
      </p>
      <input className={`${inputClass} text-center text-3xl font-bold`} inputMode="decimal" value={amountText} onChange={(e) => setAmountText(e.target.value)} placeholder="0.00" />
      <Field label="Date">
        <input type="date" className={inputClass} value={date} onChange={(e) => setDate(e.target.value)} />
      </Field>
      <div className="pb-2">
        <button className={primaryButton} disabled={amount <= 0} onClick={save}>Add {formatMoney(amount, settings.currency)}</button>
      </div>
    </Sheet>
  )
}
