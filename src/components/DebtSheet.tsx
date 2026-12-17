// Forms for the Debt payoff screen: add/edit a card or loan, and record a payment.
import { useLiveQuery } from 'dexie-react-hooks'
import { useState } from 'react'
import { db, type Debt } from '../db/db'
import { todayISO } from '../lib/dates'
import { monthlyInterest } from '../lib/debts'
import { formatMoney, toCents } from '../lib/money'
import { saveTransaction } from '../lib/transactions'
import { useSettings } from '../lib/useSettings'
import { Field, inputClass, primaryButton, Segmented, Sheet } from './ui'

export function DebtSheet({ debt, onClose }: { debt?: Debt; onClose: () => void }) {
  const settings = useSettings()
  const [kind, setKind] = useState<Debt['kind']>(debt?.kind ?? 'card')
  const [name, setName] = useState(debt?.name ?? '')
  const [owner, setOwner] = useState<Debt['owner']>(debt?.owner ?? 'A')
  const [balanceText, setBalanceText] = useState(debt ? String(debt.balance / 100) : '')
  const [aprText, setAprText] = useState(debt ? String(debt.apr) : '')
  const [paymentText, setPaymentText] = useState(debt ? String(debt.payment / 100) : '')
  const [dueDay, setDueDay] = useState<number>(debt?.dueDay ?? 0)

  if (!settings) return null
  const balance = toCents(balanceText)
  const apr = Number(aprText.replace(',', '.').replace('%', '')) || 0
  const payment = toCents(paymentText)
  const interest = monthlyInterest(balance, apr)
  const canSave = name.trim() !== '' && balance >= 0 && apr >= 0 && apr < 100 && payment > 0
  const money = (c: number) => formatMoney(c, settings.currency)

  async function save() {
    if (!canSave) return
    const data = { name: name.trim(), kind, owner, balance, apr, payment, dueDay: dueDay || undefined }
    if (debt?.id) await db.debts.update(debt.id, data)
    else await db.debts.add({ ...data, order: Date.now(), createdAt: Date.now() })
    onClose()
  }

  async function remove() {
    if (debt?.id && confirm(`Remove "${debt.name}" from your debt plan?`)) {
      await db.debts.delete(debt.id)
      onClose()
    }
  }

  return (
    <Sheet title={debt ? 'Edit debt' : 'Add a debt'} onClose={onClose}>
      <Segmented full value={kind} onChange={setKind} options={[{ value: 'card', label: '💳 Credit card' }, { value: 'loan', label: '🏦 Loan' }]} />
      <Field label="Name">
        <input className={inputClass} value={name} onChange={(e) => setName(e.target.value)} placeholder={kind === 'card' ? 'e.g. Chase Freedom' : 'e.g. Car loan, Student loan'} />
      </Field>
      <Field label="Whose is it">
        <Segmented full value={owner} onChange={setOwner} options={[{ value: 'A', label: settings.personA }, { value: 'B', label: settings.personB }, { value: 'ours', label: 'Shared' }]} />
      </Field>
      <div className="grid grid-cols-2 gap-3">
        <Field label="Balance owed now">
          <input className={inputClass} inputMode="decimal" value={balanceText} onChange={(e) => setBalanceText(e.target.value)} placeholder="0.00" />
        </Field>
        <Field label="Interest rate (APR %)">
          <input className={inputClass} inputMode="decimal" value={aprText} onChange={(e) => setAprText(e.target.value)} placeholder="e.g. 24.99" />
        </Field>
        <Field label="You'll pay each month">
          <input className={inputClass} inputMode="decimal" value={paymentText} onChange={(e) => setPaymentText(e.target.value)} placeholder="0.00" />
        </Field>
        <Field label="Payment due on">
          <select className={inputClass} value={dueDay} onChange={(e) => setDueDay(Number(e.target.value))}>
            <option value={0}>Don't remind me</option>
            {Array.from({ length: 31 }, (_, i) => i + 1).map((d) => <option key={d} value={d}>Day {d}</option>)}
          </select>
        </Field>
      </div>
      <p className="text-xs text-slate-500 dark:text-slate-400">
        The balance and APR are on your statement or in your bank's app. With a due day, you'll get a heads-up on Home before each payment.
      </p>
      {balance > 0 && apr > 0 && (
        <p className={`rounded-2xl px-4 py-3 text-sm ${payment > 0 && payment <= interest ? 'bg-red-50 text-red-700 dark:bg-red-950 dark:text-red-300' : 'bg-teal/20'}`}>
          This debt grows by about <b>{money(interest)}</b> in interest each month.
          {payment > 0 && payment <= interest && ' Your payment doesn’t cover that, so the balance won’t go down. Try paying more.'}
        </p>
      )}
      <div className="flex gap-2 pb-2">
        {debt && <button onClick={remove} className="rounded-2xl bg-red-50 px-5 font-semibold text-red-600 dark:bg-red-950 dark:text-red-400">Delete</button>}
        <button className={primaryButton} disabled={!canSave} onClick={save}>Save</button>
      </div>
    </Sheet>
  )
}

// "Made a payment": lowers the balance. Optionally also adds it as an expense, for people
// who don't have the card payment coming in from a linked bank already.
export function DebtPaymentSheet({ debt, onClose }: { debt: Debt; onClose: () => void }) {
  const settings = useSettings()
  const categories = useLiveQuery(() => db.categories.where('kind').equals('expense').filter((c) => !c.archived).sortBy('order'))
  const [amountText, setAmountText] = useState(String(Math.min(debt.payment, debt.balance) / 100))
  const [addExpense, setAddExpense] = useState(false)
  const [categoryId, setCategoryId] = useState<number | undefined>()
  const amount = toCents(amountText)

  if (!settings || !categories) return null
  const category = categoryId ?? (categories.find((c) => /debt|loan|card|bill/i.test(c.name)) ?? categories[0])?.id

  async function save() {
    if (amount <= 0) return
    await db.debts.update(debt.id!, { balance: Math.max(0, debt.balance - amount) })
    if (addExpense && category !== undefined) {
      await saveTransaction({
        kind: 'expense',
        amount,
        categoryId: category,
        date: todayISO(),
        note: `${debt.name} payment`,
        paidBy: debt.owner === 'B' ? 'B' : 'A',
        split: debt.owner,
      })
    }
    onClose()
  }

  return (
    <Sheet title={`${debt.kind === 'card' ? '💳' : '🏦'} ${debt.name}`} onClose={onClose}>
      <p className="text-sm text-slate-500 dark:text-slate-400">How much did you pay? It comes off the balance of {formatMoney(debt.balance, settings.currency)}.</p>
      <input className={`${inputClass} text-center text-3xl font-bold`} inputMode="decimal" value={amountText} onChange={(e) => setAmountText(e.target.value)} placeholder="0.00" />
      <label className="flex items-start gap-3 text-sm">
        <input type="checkbox" className="mt-0.5 h-5 w-5 accent-indigo-600" checked={addExpense} onChange={(e) => setAddExpense(e.target.checked)} />
        <span>Also add it to Transactions as an expense <span className="text-slate-500 dark:text-slate-400">(skip this if the payment already shows up from your linked bank)</span></span>
      </label>
      {addExpense && (
        <Field label="Category">
          <select className={inputClass} value={category ?? ''} onChange={(e) => setCategoryId(Number(e.target.value))}>
            {categories.map((c) => <option key={c.id} value={c.id}>{c.icon} {c.name}</option>)}
          </select>
        </Field>
      )}
      <div className="pb-2">
        <button className={primaryButton} disabled={amount <= 0} onClick={save}>Paid {formatMoney(amount, settings.currency)}</button>
      </div>
    </Sheet>
  )
}
