// Subscription finder: charges that repeat on a schedule (streaming, apps, gym...),
// found in your transactions. Hide ones you know about, or turn one into a recurring bill.
import { useLiveQuery } from 'dexie-react-hooks'
import { useState } from 'react'
import { Link } from 'react-router-dom'
import { BackIcon } from '../components/Icons'
import RecurringSheet from '../components/RecurringSheet'
import { Card } from '../components/ui'
import { db } from '../db/db'
import { friendlyDate } from '../lib/dates'
import { formatMoney } from '../lib/money'
import { EVERY_LABEL, useSubscriptions, type FoundCharge } from '../lib/subscriptions'
import { useSettings } from '../lib/useSettings'

export default function Subscriptions() {
  const settings = useSettings()
  const subs = useSubscriptions()
  const categories = useLiveQuery(() => db.categories.toArray())
  const [making, setMaking] = useState<FoundCharge | null>(null)
  const [showHidden, setShowHidden] = useState(false)

  if (!settings || !subs || !categories) return null
  const money = (c: number) => formatMoney(c, settings.currency)
  const categoryById = new Map(categories.map((c) => [c.id!, c]))
  const hide = (f: FoundCharge) => db.ignoredCharges.add({ key: f.key, createdAt: Date.now() })
  const unhide = (id: number) => db.ignoredCharges.delete(id)

  return (
    <>
      <header className="mb-4 flex items-center gap-2">
        <Link to="/" aria-label="Back" className="-ml-2 rounded-full p-2 hover:bg-slate-200 dark:hover:bg-slate-800"><BackIcon /></Link>
        <h1 className="flex-1 text-[1.9rem] leading-tight font-bold">Subscriptions</h1>
      </header>

      <div className="space-y-4">
        <div className="rounded-[2rem] bg-rose/70 p-6 md:p-8 dark:bg-indigo-900">
          <p className="text-sm font-medium text-slate-700 dark:text-indigo-200">Repeating charges found</p>
          <p className="mt-1 font-display text-[3rem] leading-none font-bold tracking-tight tabular-nums">{money(subs.totalPerMonth)}</p>
          <p className="mt-1 text-sm text-slate-700 dark:text-indigo-200">
            a month · {subs.found.length} {subs.found.length === 1 ? 'charge' : 'charges'} · about {money(subs.totalPerMonth * 12)} a year
          </p>
        </div>

        <p className="text-sm text-slate-500 dark:text-slate-400">
          These look like subscriptions: the same place charging about the same amount on a schedule, from your linked banks or what you typed in. Cancel the ones you forgot about, hide the ones you know, or make one a recurring bill so you get a heads-up before it's due.
        </p>

        {subs.found.length === 0 ? (
          <Card className="text-center text-slate-500 dark:text-slate-400">
            <div className="mb-2 text-4xl">🔍</div>
            <p>Nothing repeating found yet. Subscriptions show up here after they've charged you at least twice.</p>
          </Card>
        ) : (
          <Card flush className="divide-y divide-slate-100 dark:divide-slate-800">
            {subs.found.map((f) => {
              const c = categoryById.get(f.categoryId)
              return (
                <div key={f.key} className="px-5 py-4">
                  <div className="flex items-center gap-3">
                    <span className="grid h-10 w-10 shrink-0 place-items-center rounded-2xl text-xl" style={{ background: (c?.color ?? '#a8998b') + '22' }}>{c?.icon ?? '🔁'}</span>
                    <span className="min-w-0 flex-1">
                      <span className="block truncate font-medium">{f.name}</span>
                      <span className="block text-xs text-slate-500 dark:text-slate-400">
                        {EVERY_LABEL[f.every]} · charged {f.count} times · next about {friendlyDate(f.nextDate)}
                      </span>
                    </span>
                    <span className="text-right">
                      <span className="block font-semibold tabular-nums">{money(f.amount)}</span>
                      {f.every !== 'month' && <span className="block text-xs text-slate-500 tabular-nums dark:text-slate-400">{money(f.perMonth)}/mo</span>}
                    </span>
                  </div>
                  <div className="mt-3 flex gap-2 pl-13">
                    {f.every === 'month' && (
                      <button onClick={() => setMaking(f)} className="rounded-xl bg-indigo-50 px-3 py-1.5 text-sm font-semibold text-indigo-700 dark:bg-indigo-950 dark:text-indigo-300">
                        Make it a bill
                      </button>
                    )}
                    <button onClick={() => hide(f)} className="rounded-xl bg-slate-100 px-3 py-1.5 text-sm font-semibold text-slate-600 dark:bg-slate-800 dark:text-slate-300">
                      Hide
                    </button>
                  </div>
                </div>
              )
            })}
          </Card>
        )}

        {subs.ignored.length > 0 && (
          <div>
            <button onClick={() => setShowHidden(!showHidden)} className="text-sm font-semibold text-indigo-600 dark:text-indigo-400">
              {showHidden ? 'Hide' : 'Show'} hidden ({subs.ignored.length})
            </button>
            {showHidden && (
              <Card flush className="mt-2 divide-y divide-slate-100 dark:divide-slate-800">
                {subs.ignored.map((i) => (
                  <div key={i.id} className="flex items-center gap-3 px-5 py-3 text-sm">
                    <span className="flex-1 capitalize">{i.key}</span>
                    <button onClick={() => unhide(i.id!)} className="font-semibold text-indigo-600 dark:text-indigo-400">Show again</button>
                  </div>
                ))}
              </Card>
            )}
          </div>
        )}
        <p className="text-center text-xs text-slate-400">Charges that are already recurring bills aren't listed. <Link to="/recurring" className="underline">See recurring bills</Link></p>
      </div>

      {making && (
        <RecurringSheet
          preset={{
            name: making.name,
            amount: making.amount,
            categoryId: making.categoryId,
            paidBy: making.paidBy,
            split: making.split,
            shareA: making.shareA,
            dayOfMonth: Math.min(28, Number(making.lastDate.slice(8))),
          }}
          onSaved={() => hide(making)}
          onClose={() => setMaking(null)}
        />
      )}
    </>
  )
}
