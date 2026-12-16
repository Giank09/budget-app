// Groceries: your shopping lists (one per store) and past trips.
// Tap a store to start a list, add items with prices, then press "Buy" on the list.
import { useLiveQuery } from 'dexie-react-hooks'
import { useState } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import { Card, ScreenHeader, inputClass } from '../components/ui'
import { db } from '../db/db'
import { friendlyDate } from '../lib/dates'
import { STORES, copyList, createList, itemKey, listTotal, storeStyle } from '../lib/groceries'
import { formatMoney } from '../lib/money'
import { useSettings } from '../lib/useSettings'

export default function Groceries() {
  const settings = useSettings()
  const navigate = useNavigate()
  const lists = useLiveQuery(() => db.groceryLists.toArray())
  const items = useLiveQuery(() => db.groceryItems.toArray())
  const [otherOpen, setOtherOpen] = useState(false)
  const [otherName, setOtherName] = useState('')

  if (!settings || !lists || !items) return null
  const money = (c: number) => formatMoney(c, settings.currency)
  const itemsOf = (id: number) => items.filter((i) => i.listId === id)
  const open = lists.filter((l) => l.status === 'open').sort((a, b) => a.createdAt - b.createdAt)
  const past = lists
    .filter((l) => l.status === 'bought')
    .sort((a, b) => (b.boughtDate ?? '').localeCompare(a.boughtDate ?? '') || b.createdAt - a.createdAt)
    .slice(0, 20)

  // Tapping a store opens its list, or starts one if there isn't one yet.
  async function openStore(store: string) {
    const name = store.trim()
    if (!name) return
    const existing = open.find((l) => itemKey(l.store) === itemKey(name))
    navigate(`/groceries/${existing ? existing.id : await createList(name)}`)
  }

  // Other stores you've shopped at before, so they're one tap away too.
  const usedStores = [...new Set(lists.map((l) => l.store))].filter((s) => !STORES.some((p) => itemKey(p.name) === itemKey(s)))

  return (
    <>
      <ScreenHeader title="Groceries" />

      <Card className="mb-4">
        <h2 className="mb-1 font-semibold">Start a list</h2>
        <p className="mb-3 text-sm text-slate-500 dark:text-slate-400">Pick the store. Both of you see the same lists once sync is on.</p>
        <div className="flex flex-wrap gap-2">
          {[...STORES.map((s) => s.name), ...usedStores].map((store) => (
            <button
              key={store}
              onClick={() => openStore(store)}
              className={`flex items-center gap-2 rounded-2xl px-4 py-3 font-semibold active:scale-[0.98] ${storeStyle(store).color}`}
            >
              <span className="text-xl">{storeStyle(store).emoji}</span> {store}
            </button>
          ))}
          <button
            onClick={() => setOtherOpen((o) => !o)}
            className="rounded-2xl border-2 border-dashed border-slate-300 px-4 py-2.5 font-medium text-slate-500 dark:border-slate-700"
          >
            + Other store
          </button>
        </div>
        {otherOpen && (
          <form
            className="mt-3 flex gap-2"
            onSubmit={(e) => {
              e.preventDefault()
              openStore(otherName)
            }}
          >
            <input autoFocus value={otherName} onChange={(e) => setOtherName(e.target.value)} placeholder="Store name, e.g. Walmart" className={inputClass} />
            <button disabled={!otherName.trim()} className="shrink-0 rounded-2xl bg-indigo-600 px-4 font-semibold text-white disabled:opacity-40">
              Start
            </button>
          </form>
        )}
      </Card>

      {open.length > 0 && (
        <section className="mb-6">
          <h2 className="mb-2 px-1 text-sm font-semibold text-slate-500 uppercase dark:text-slate-400">Shopping lists</h2>
          <div className="grid gap-3 md:grid-cols-2">
            {open.map((l) => {
              const its = itemsOf(l.id!)
              const inCart = its.filter((i) => i.inCart).length
              return (
                <Link key={l.id} to={`/groceries/${l.id}`} className="flex items-center gap-3 rounded-3xl bg-white p-5 shadow-sm dark:bg-slate-900">
                  <span className={`grid h-12 w-12 place-items-center rounded-2xl text-2xl ${storeStyle(l.store).color}`}>{storeStyle(l.store).emoji}</span>
                  <span className="min-w-0 flex-1">
                    <span className="block truncate font-semibold">{l.store}</span>
                    <span className="block text-sm text-slate-500 dark:text-slate-400">
                      {its.length === 0 ? 'Empty list' : `${its.length} ${its.length === 1 ? 'item' : 'items'}${inCart ? `, ${inCart} in the cart` : ''}`}
                    </span>
                  </span>
                  <span className="font-display text-lg font-bold tabular-nums">{money(listTotal(its))}</span>
                  <span className="text-slate-400">›</span>
                </Link>
              )
            })}
          </div>
        </section>
      )}

      {past.length > 0 && (
        <section>
          <h2 className="mb-2 px-1 text-sm font-semibold text-slate-500 uppercase dark:text-slate-400">Past trips</h2>
          <Card flush>
            <div className="divide-y divide-slate-100 dark:divide-slate-800">
              {past.map((l) => (
                <div key={l.id} className="flex items-center gap-3 px-5 py-3">
                  <Link to={`/groceries/${l.id}`} className="flex min-w-0 flex-1 items-center gap-3">
                    <span className="text-xl">{storeStyle(l.store).emoji}</span>
                    <span className="min-w-0 flex-1">
                      <span className="block truncate font-medium">{l.store}</span>
                      <span className="block text-xs text-slate-500 dark:text-slate-400">
                        {l.boughtDate ? friendlyDate(l.boughtDate) : ''} · {itemsOf(l.id!).length} items
                      </span>
                    </span>
                    <span className="font-semibold tabular-nums">{money(l.total ?? 0)}</span>
                  </Link>
                  <button
                    onClick={async () => navigate(`/groceries/${await copyList(l)}`)}
                    className="shrink-0 rounded-xl bg-slate-100 px-3 py-1.5 text-xs font-semibold dark:bg-slate-800"
                  >
                    Shop again
                  </button>
                </div>
              ))}
            </div>
          </Card>
        </section>
      )}

      {open.length === 0 && past.length === 0 && (
        <p className="px-1 text-center text-sm text-slate-500 dark:text-slate-400">
          No lists yet. Tap Aldi or Sam's Club above to make your first one.
        </p>
      )}
    </>
  )
}
