// One grocery list: add items with a quantity and price, tick them off in the store,
// and press "Buy" to add the total to the budget as one expense.
import { useLiveQuery } from 'dexie-react-hooks'
import { useEffect, useRef, useState } from 'react'
import { Link, useNavigate, useParams } from 'react-router-dom'
import { BackIcon } from '../components/Icons'
import { Card, Field, Segmented, Sheet, inputClass, primaryButton } from '../components/ui'
import { db, type GroceryItem, type GroceryList, type Person, type Split } from '../db/db'
import { friendlyDate, todayISO } from '../lib/dates'
import { addItem, buyList, copyList, deleteList, itemKey, knownItems, lineTotal, listTotal, storeStyle, undoBuy, type KnownItem } from '../lib/groceries'
import { currencySymbol, formatMoney, toCents } from '../lib/money'
import { useSettings } from '../lib/useSettings'

// 349 cents -> "3.49" for a text box
const centsText = (c: number) => (c ? (c / 100).toFixed(2) : '')

export default function GroceryListScreen() {
  const { id } = useParams()
  const listId = Number(id)
  const navigate = useNavigate()
  const settings = useSettings()
  // null = this list doesn't exist (e.g. deleted on the other phone)
  const list = useLiveQuery(async () => (await db.groceryLists.get(listId)) ?? null, [listId])
  const items = useLiveQuery(() => db.groceryItems.where('listId').equals(listId).toArray(), [listId])
  const [buying, setBuying] = useState(false)

  if (!settings || list === undefined || !items) return null
  if (list === null) {
    return (
      <Card className="text-center">
        <p className="mb-3">This list isn't here anymore.</p>
        <Link to="/groceries" className="font-semibold text-indigo-600 dark:text-indigo-400">Back to Groceries</Link>
      </Card>
    )
  }

  const money = (c: number) => formatMoney(c, settings.currency)
  const open = list.status === 'open'
  // Still to grab first, then what's already in the cart. Oldest first within each.
  const sorted = [...items].sort((a, b) => a.inCart - b.inCart || a.createdAt - b.createdAt)
  const total = listTotal(items)
  const cartItems = items.filter((i) => i.inCart)
  const missingPrices = items.filter((i) => !i.price).length

  async function remove() {
    const what = open ? 'this list' : 'this past trip (the expense stays in your budget)'
    if (!confirm(`Delete ${what}?`)) return
    await deleteList(listId)
    navigate('/groceries')
  }

  return (
    <>
      <header className="mb-4 flex items-center gap-2">
        <Link to="/groceries" aria-label="Back" className="-ml-2 rounded-full p-2 hover:bg-slate-200 dark:hover:bg-slate-800"><BackIcon /></Link>
        <span className={`grid h-10 w-10 place-items-center rounded-xl text-xl ${storeStyle(list.store).color}`}>{storeStyle(list.store).emoji}</span>
        <h1 className="min-w-0 flex-1 truncate text-[1.9rem] leading-tight font-bold">{list.store}</h1>
        <button onClick={remove} className="rounded-xl px-2 py-1 text-sm font-medium text-slate-500">Delete</button>
      </header>

      {!open && (
        <div className="mb-4 rounded-3xl bg-emerald-50 p-5 shadow-sm dark:bg-emerald-950">
          <p className="mb-3">
            ✅ Bought {list.boughtDate ? friendlyDate(list.boughtDate).replace(/^(Today|Yesterday)$/, (d) => d.toLowerCase()) : ''} for{' '}
            <b>{money(list.total ?? 0)}</b>. It's in your budget as one expense.
          </p>
          <div className="flex gap-2">
            <button onClick={async () => navigate(`/groceries/${await copyList(list)}`)} className="flex-1 rounded-2xl bg-indigo-600 py-2.5 font-semibold text-white">
              Shop again
            </button>
            <button
              onClick={() => confirm('Undo this purchase? The expense is removed from your budget and the list opens again.') && undoBuy(list)}
              className="rounded-2xl bg-white px-4 py-2.5 font-semibold text-slate-700 dark:bg-slate-900 dark:text-slate-200"
            >
              Undo
            </button>
          </div>
        </div>
      )}

      {open && <AddItemForm list={list} currency={settings.currency} />}

      {items.length === 0 ? (
        <p className="py-6 text-center text-sm text-slate-500 dark:text-slate-400">Nothing on the list yet. Add your first item above.</p>
      ) : (
        <Card flush className="mb-4">
          <div className="divide-y divide-slate-100 dark:divide-slate-800">
            {sorted.map((i) => (
              <ItemRow key={i.id} item={i} editable={open} currency={settings.currency} />
            ))}
          </div>
        </Card>
      )}

      {/* The total and the Buy button stay at the bottom of the screen while you scroll. */}
      {open && items.length > 0 && (
        <div className="sticky bottom-[calc(env(safe-area-inset-bottom)+5.75rem)] lg:bottom-4">
          <div className="flex items-center gap-3 rounded-3xl bg-slate-900 p-4 pl-5 text-white shadow-xl dark:bg-slate-800">
            <div className="min-w-0 flex-1">
              <p className="text-xs text-slate-300">
                Total · {items.length} {items.length === 1 ? 'item' : 'items'}
                {cartItems.length > 0 && cartItems.length < items.length && <> · in cart {money(listTotal(cartItems))}</>}
              </p>
              <p className="font-display text-2xl font-bold tabular-nums">{money(total)}</p>
              {missingPrices > 0 && <p className="text-xs text-honey">{missingPrices} without a price</p>}
            </div>
            <button onClick={() => setBuying(true)} className="rounded-2xl bg-honey px-6 py-3 text-lg font-bold text-slate-900 active:scale-[0.97]">
              Buy
            </button>
          </div>
        </div>
      )}

      {buying && <BuySheet list={list} total={total} onClose={() => setBuying(false)} />}
    </>
  )
}

// The row at the top for adding an item. Typing a name you've bought before fills in last time's price.
function AddItemForm({ list, currency }: { list: GroceryList; currency: string }) {
  const [name, setName] = useState('')
  const [qty, setQty] = useState('1')
  const [price, setPrice] = useState('')
  const [priceTouched, setPriceTouched] = useState(false)
  const nameRef = useRef<HTMLInputElement>(null)
  const items = useLiveQuery(() => db.groceryItems.toArray())
  const [known, setKnown] = useState<Map<string, KnownItem>>(new Map())

  // Re-read the remembered prices whenever any grocery item changes.
  useEffect(() => {
    knownItems(list.store).then(setKnown)
  }, [list.store, items])

  const match = known.get(itemKey(name))
  function onName(v: string) {
    setName(v)
    const m = known.get(itemKey(v))
    if (!priceTouched) setPrice(m?.price ? centsText(m.price) : '')
  }

  async function add(e: React.FormEvent) {
    e.preventDefault()
    if (!name.trim()) return
    const q = Math.max(1, Math.round(Number(qty) || 1))
    await addItem(list.id!, match?.name && itemKey(match.name) === itemKey(name) ? match.name : name, q, toCents(price))
    setName('')
    setQty('1')
    setPrice('')
    setPriceTouched(false)
    nameRef.current?.focus()
  }

  return (
    <Card className="mb-4">
      <form onSubmit={add} className="space-y-2">
        <input
          ref={nameRef}
          value={name}
          onChange={(e) => onName(e.target.value)}
          placeholder="Add an item, e.g. Eggs"
          list="grocery-known-items"
          autoComplete="off"
          enterKeyHint="next"
          className={inputClass}
        />
        <datalist id="grocery-known-items">
          {[...known.values()].map((k) => (
            <option key={k.name} value={k.name} />
          ))}
        </datalist>
        <div className="flex gap-2">
          <label className="flex w-24 shrink-0 items-center gap-1 rounded-2xl border border-slate-200 bg-white px-3 dark:border-slate-700 dark:bg-slate-800">
            <span className="text-sm text-slate-500">Qty</span>
            <input inputMode="numeric" value={qty} onChange={(e) => setQty(e.target.value.replace(/[^0-9]/g, ''))} className="w-full bg-transparent py-3 text-base outline-none" />
          </label>
          <label className="flex min-w-0 flex-1 items-center gap-1 rounded-2xl border border-slate-200 bg-white px-3 dark:border-slate-700 dark:bg-slate-800">
            <span className="text-slate-500">{currencySymbol(currency)}</span>
            <input
              inputMode="decimal"
              value={price}
              onChange={(e) => {
                setPrice(e.target.value)
                setPriceTouched(true)
              }}
              placeholder="Price each"
              className="w-full min-w-0 bg-transparent py-3 text-base outline-none"
            />
          </label>
          <button disabled={!name.trim()} className="shrink-0 rounded-2xl bg-indigo-600 px-5 font-semibold text-white disabled:opacity-40">
            Add
          </button>
        </div>
        {match?.price && !priceTouched ? (
          <p className="text-xs text-slate-500 dark:text-slate-400">Last price: {formatMoney(match.price, currency)}. Change it if it's different today.</p>
        ) : null}
      </form>
    </Card>
  )
}

// One item: tick it off, change how many, change the price, or remove it.
function ItemRow({ item, editable, currency }: { item: GroceryItem; editable: boolean; currency: string }) {
  const money = (c: number) => formatMoney(c, currency)
  const update = (changes: Partial<GroceryItem>) => db.groceryItems.update(item.id!, changes)

  return (
    <div className={`flex items-center gap-3 px-4 py-3 ${item.inCart ? 'opacity-55' : ''}`}>
      <button
        aria-label={item.inCart ? 'Take out of cart' : 'Put in cart'}
        disabled={!editable}
        onClick={() => update({ inCart: item.inCart ? 0 : 1 })}
        className={`grid h-7 w-7 shrink-0 place-items-center rounded-full border-2 text-sm font-bold ${
          item.inCart ? 'border-teal bg-teal text-white' : 'border-slate-300 dark:border-slate-600'
        }`}
      >
        {item.inCart ? '✓' : ''}
      </button>
      <div className="min-w-0 flex-1">
        <p className={`truncate font-medium ${item.inCart ? 'line-through' : ''}`}>{item.name}</p>
        {editable ? (
          <div className="mt-1 flex items-center gap-1.5 text-sm">
            <div className="flex items-center rounded-xl bg-slate-100 dark:bg-slate-800">
              <button aria-label="One less" onClick={() => item.qty > 1 && update({ qty: item.qty - 1 })} className="px-2.5 py-1 text-lg leading-none">−</button>
              <span className="min-w-5 text-center font-semibold tabular-nums">{item.qty}</span>
              <button aria-label="One more" onClick={() => update({ qty: item.qty + 1 })} className="px-2.5 py-1 text-lg leading-none">+</button>
            </div>
            <span className="text-slate-400">×</span>
            {/* Saved when you leave the box. "key" refreshes it if the price changes on the other phone. */}
            <input
              key={item.price}
              defaultValue={centsText(item.price)}
              inputMode="decimal"
              placeholder="price"
              aria-label={`Price of ${item.name}`}
              onBlur={(e) => {
                const cents = toCents(e.target.value)
                if (cents !== item.price) update({ price: cents })
              }}
              onKeyDown={(e) => e.key === 'Enter' && (e.target as HTMLInputElement).blur()}
              className={`w-20 rounded-xl px-2 py-1 tabular-nums ${item.price ? 'bg-slate-100 dark:bg-slate-800' : 'bg-honey/30 placeholder:text-amber-800 dark:placeholder:text-amber-200'}`}
            />
          </div>
        ) : (
          <p className="text-sm text-slate-500 dark:text-slate-400">
            {item.qty} × {money(item.price)}
          </p>
        )}
      </div>
      <span className="font-semibold tabular-nums">{money(lineTotal(item))}</span>
      {editable && (
        <button aria-label={`Remove ${item.name}`} onClick={() => db.groceryItems.delete(item.id!)} className="-mr-1 rounded-full px-1.5 text-xl leading-none text-slate-400">
          ×
        </button>
      )}
    </div>
  )
}

// What "Buy" asks before adding the expense: the receipt total (tax or coupons can change it),
// the category, who paid, and whose it is (shared by default).
function BuySheet({ list, total, onClose }: { list: GroceryList; total: number; onClose: () => void }) {
  const settings = useSettings()
  const categories = useLiveQuery(() => db.categories.orderBy('order').filter((c) => c.kind === 'expense' && !c.archived).toArray())
  const [amountText, setAmountText] = useState(centsText(total))
  const [categoryId, setCategoryId] = useState<number | undefined>()
  const [paidBy, setPaidBy] = useState<Person>((localStorage.getItem('lastPaidBy') as Person) || 'A')
  const [split, setSplit] = useState<Split>('ours')
  const [date, setDate] = useState(todayISO())
  const [saving, setSaving] = useState(false)

  // Default to the "Groceries" category.
  const groceries = categories?.find((c) => /grocer/i.test(c.name)) ?? categories?.find((c) => /food/i.test(c.name)) ?? categories?.[0]
  const chosen = categoryId ?? groceries?.id
  const amount = toCents(amountText)

  if (!settings || !categories) return null
  const names = { A: settings.personA, B: settings.personB }

  async function buy() {
    if (!amount || chosen === undefined) return
    setSaving(true)
    await buyList(list, { amount, categoryId: chosen, date, paidBy, split })
    onClose()
  }

  return (
    <Sheet title={`Buy at ${list.store}`} onClose={onClose}>
      <Field label="Total paid">
        <div className="flex items-center gap-1 rounded-2xl border border-slate-200 bg-white px-4 dark:border-slate-700 dark:bg-slate-800">
          <span className="text-2xl text-slate-500">{currencySymbol(settings.currency)}</span>
          <input
            inputMode="decimal"
            value={amountText}
            onChange={(e) => setAmountText(e.target.value)}
            className="w-full bg-transparent py-3 font-display text-3xl font-bold tabular-nums outline-none"
          />
        </div>
        <span className="mt-1 block text-xs text-slate-500 dark:text-slate-400">
          The list adds up to {formatMoney(total, settings.currency)}. Change it if the receipt is different (tax, coupons).
        </span>
      </Field>
      <Field label="Category">
        <select value={chosen} onChange={(e) => setCategoryId(Number(e.target.value))} className={inputClass}>
          {categories.map((c) => (
            <option key={c.id} value={c.id}>
              {c.icon} {c.name}
            </option>
          ))}
        </select>
      </Field>
      <div>
        <span className="mb-1 block text-sm font-medium">Paid by</span>
        <Segmented value={paidBy} onChange={setPaidBy} options={[{ value: 'A', label: names.A }, { value: 'B', label: names.B }]} full />
      </div>
      <div>
        <span className="mb-1 block text-sm font-medium">Whose is it?</span>
        <Segmented
          value={split}
          onChange={setSplit}
          options={[
            { value: 'ours', label: 'Ours (50/50)' },
            { value: 'A', label: names.A },
            { value: 'B', label: names.B },
          ]}
          full
        />
      </div>
      <Field label="Date">
        <input type="date" value={date} onChange={(e) => e.target.value && setDate(e.target.value)} className={inputClass} />
      </Field>
      <button onClick={buy} disabled={!amount || chosen === undefined || saving} className={primaryButton}>
        {amount ? `Add ${formatMoney(amount, settings.currency)} to the budget` : 'Enter the total'}
      </button>
    </Sheet>
  )
}
