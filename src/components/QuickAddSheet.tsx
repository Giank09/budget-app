// The quick-add sheet that slides up when you press "+".
// Fastest path: type the amount → tap a category → Save. Who paid and the split
// remember your last choice. Also used to edit a transaction (with a Delete button).
import { useLiveQuery } from 'dexie-react-hooks'
import { useCallback, useEffect, useState } from 'react'
import { db, type Kind, type Person, type Split, type Transaction } from '../db/db'
import { todayISO } from '../lib/dates'
import { currencySymbol, formatMoney, toCents } from '../lib/money'
import { deleteTransaction, saveTransaction } from '../lib/transactions'
import { useSettings } from '../lib/useSettings'

const KEYS = ['1', '2', '3', '4', '5', '6', '7', '8', '9', '.', '0', '⌫']

// Turns cents back into the text shown on the number pad: 1250 -> "12.5"
const centsToText = (c: number) => String(c / 100)

export default function QuickAddSheet({ editing, onClose }: { editing?: Transaction; onClose: () => void }) {
  const settings = useSettings()
  const categories = useLiveQuery(() => db.categories.orderBy('order').filter((c) => !c.archived).toArray())

  // ----- Form state (filled in from the transaction when editing) -----
  const [kind, setKind] = useState<Kind>(editing?.kind ?? 'expense')
  const [amountText, setAmountText] = useState(editing ? centsToText(editing.amount) : '')
  const [categoryId, setCategoryId] = useState<number | undefined>(editing?.categoryId)
  const [paidBy, setPaidBy] = useState<Person>(editing?.paidBy ?? ((localStorage.getItem('lastPaidBy') as Person) || 'A'))
  const [split, setSplit] = useState<Split>(editing?.split ?? ((localStorage.getItem('lastSplit') as Split) || 'ours'))
  const [customAText, setCustomAText] = useState(editing?.split === 'custom' ? centsToText(editing.shareA) : '')
  const [date, setDate] = useState(editing?.date ?? todayISO())
  const [note, setNote] = useState(editing?.note ?? '')

  const amount = toCents(amountText)
  const visibleCategories = categories?.filter((c) => c.kind === kind) ?? []
  const canSave = amount > 0 && categoryId !== undefined && visibleCategories.some((c) => c.id === categoryId)

  // What happens when a number pad key is pressed.
  const press = useCallback((key: string) => {
    setAmountText((t) => {
      if (key === '⌫') return t.slice(0, -1)
      if (key === '.') return t.includes('.') ? t : (t || '0') + '.'
      if (t.includes('.') && t.split('.')[1].length >= 2) return t // max 2 decimals
      if (t.replace('.', '').length >= 8) return t // max 8 digits
      if (t === '0') return key // no leading zeros like "05"
      return t + key
    })
  }, [])

  async function save() {
    if (!canSave) return
    await saveTransaction({
      id: editing?.id,
      kind,
      amount,
      categoryId: categoryId!,
      date,
      note,
      paidBy,
      split,
      customShareA: toCents(customAText),
    })
    onClose()
  }

  async function remove() {
    if (editing?.id && confirm('Delete this transaction?')) {
      await deleteTransaction(editing.id)
      onClose()
    }
  }

  // On a computer you can also type the amount, press Enter to save, or Escape to close.
  useEffect(() => {
    function onKey(e: KeyboardEvent) {
      const typing = (e.target as HTMLElement).closest('input, select, textarea')
      if (e.key === 'Escape') onClose()
      if (typing) return
      if (/^[0-9]$/.test(e.key)) press(e.key)
      else if (e.key === '.' || e.key === ',') press('.')
      else if (e.key === 'Backspace') press('⌫')
      else if (e.key === 'Enter') document.getElementById('quick-add-save')?.click()
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [press, onClose])

  if (!settings) return null
  const names = { A: settings.personA, B: settings.personB }
  const splitOptions: { value: Split; label: string }[] = [
    { value: 'A', label: names.A },
    { value: 'B', label: names.B },
    { value: 'ours', label: 'Ours' },
    { value: 'custom', label: 'Custom' },
  ]

  return (
    <div className="animate-fade-in fixed inset-0 z-50 flex items-end justify-center bg-black/40 lg:items-center" onClick={onClose}>
      <div
        className="animate-slide-up pb-safe max-h-[95%] w-full max-w-lg overflow-y-auto rounded-t-3xl bg-white px-5 pt-3 lg:rounded-3xl lg:pt-5 dark:bg-slate-900"
        onClick={(e) => e.stopPropagation()} // clicks inside the sheet shouldn't close it
      >
        <div className="mx-auto mb-3 h-1.5 w-10 rounded-full bg-slate-300 lg:hidden dark:bg-slate-700" />

        {/* Expense / Income switch and Close */}
        <div className="mb-2 flex items-center justify-between">
          <Segmented
            value={kind}
            onChange={(k) => { setKind(k); setCategoryId(undefined) }}
            options={[{ value: 'expense', label: 'Expense' }, { value: 'income', label: 'Income' }]}
          />
          <button onClick={onClose} className="rounded-full px-3 py-1 text-sm font-medium text-slate-500">
            Cancel
          </button>
        </div>

        {/* The big amount */}
        <div className={`my-3 text-center text-5xl font-bold tabular-nums ${amount ? '' : 'text-slate-300 dark:text-slate-600'}`}>
          <span className="mr-1 text-3xl align-top">{currencySymbol(settings.currency)}</span>
          {amountText || '0'}
        </div>

        {/* Category chips */}
        <div className="-mx-5 mb-3 flex gap-2 overflow-x-auto px-5 pb-1">
          {visibleCategories.map((c) => {
            const selected = c.id === categoryId
            return (
              <button
                key={c.id}
                onClick={() => setCategoryId(c.id)}
                className={`flex shrink-0 flex-col items-center gap-1 rounded-2xl border-2 px-3 py-2 text-xs font-medium ${
                  selected ? 'border-indigo-500 bg-indigo-50 dark:bg-indigo-950' : 'border-transparent bg-slate-100 dark:bg-slate-800'
                }`}
              >
                <span className="text-2xl">{c.icon}</span>
                {c.name}
              </button>
            )
          })}
        </div>

        {/* Who paid and the split */}
        <Row label={kind === 'expense' ? 'Paid by' : 'Received by'}>
          <Segmented value={paidBy} onChange={setPaidBy} options={[{ value: 'A', label: names.A }, { value: 'B', label: names.B }]} />
        </Row>
        <div className="mb-3">
          <span className="mb-1.5 block text-sm text-slate-500 dark:text-slate-400">Whose is it?</span>
          <Segmented value={split} onChange={setSplit} options={splitOptions} full />
          {split === 'ours' && amount > 0 && (
            <p className="mt-1.5 text-xs text-slate-500 dark:text-slate-400">
              Split 50/50: {formatMoney(amount - Math.floor(amount / 2), settings.currency)} each
            </p>
          )}
        </div>
        {split === 'custom' && (
          <Row label={`${names.A}'s part`}>
            <div className="flex items-center gap-2 text-sm">
              <input
                inputMode="decimal"
                value={customAText}
                onChange={(e) => setCustomAText(e.target.value)}
                placeholder="0"
                className="w-24 rounded-xl bg-slate-100 px-3 py-2 text-right dark:bg-slate-800"
              />
              <span className="text-slate-500 dark:text-slate-400">
                {names.B}: {formatMoney(Math.max(amount - toCents(customAText), 0), settings.currency)}
              </span>
            </div>
          </Row>
        )}

        {/* Date and optional note */}
        <div className="mb-3 flex gap-2">
          <input type="date" value={date} onChange={(e) => e.target.value && setDate(e.target.value)} className="rounded-xl bg-slate-100 px-3 py-2 text-sm dark:bg-slate-800" />
          <input value={note} onChange={(e) => setNote(e.target.value)} placeholder="Note (optional)" className="min-w-0 flex-1 rounded-xl bg-slate-100 px-3 py-2 text-sm dark:bg-slate-800" />
        </div>

        {/* Number pad */}
        <div className="grid grid-cols-3 gap-2">
          {KEYS.map((k) => (
            <button
              key={k}
              onClick={() => press(k)}
              className="rounded-2xl bg-slate-100 py-3.5 text-2xl font-semibold active:bg-slate-200 dark:bg-slate-800 dark:active:bg-slate-700"
            >
              {k}
            </button>
          ))}
        </div>

        <div className="mt-3 mb-4 flex gap-2">
          {editing && (
            <button onClick={remove} className="rounded-2xl bg-red-50 px-5 py-4 font-semibold text-red-600 dark:bg-red-950">
              Delete
            </button>
          )}
          <button
            id="quick-add-save"
            onClick={save}
            disabled={!canSave}
            className="flex-1 rounded-2xl bg-indigo-600 py-4 text-lg font-semibold text-white active:scale-[0.98] disabled:opacity-40"
          >
            {!amount ? 'Enter an amount' : categoryId === undefined ? 'Pick a category' : editing ? 'Save changes' : 'Save'}
          </button>
        </div>
      </div>
    </div>
  )
}

// A label on the left with controls on the right.
function Row({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <div className="mb-3 flex items-center justify-between gap-3">
      <span className="shrink-0 text-sm text-slate-500 dark:text-slate-400">{label}</span>
      {children}
    </div>
  )
}

// A row of buttons where exactly one is selected (like an iPhone toggle).
// "full" stretches it across the whole width with equal-size buttons.
function Segmented<T extends string>({ value, onChange, options, full }: {
  value: T
  onChange: (v: T) => void
  options: { value: T; label: string }[]
  full?: boolean
}) {
  return (
    <div
      className={`gap-1 rounded-2xl bg-slate-100 p-1 dark:bg-slate-800 ${full ? 'grid' : 'flex'}`}
      style={full ? { gridTemplateColumns: `repeat(${options.length}, minmax(0, 1fr))` } : undefined}
    >
      {options.map((o) => (
        <button
          key={o.value}
          onClick={() => onChange(o.value)}
          className={`truncate rounded-xl px-2 py-1.5 text-sm font-medium whitespace-nowrap ${
            value === o.value ? 'bg-white shadow-sm dark:bg-slate-950' : 'text-slate-500 dark:text-slate-400'
          }`}
        >
          {o.label}
        </button>
      ))}
    </div>
  )
}
