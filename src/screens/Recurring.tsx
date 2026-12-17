// List of recurring bills (opened from Settings).
import { useLiveQuery } from 'dexie-react-hooks'
import { useState } from 'react'
import { Link } from 'react-router-dom'
import { BackIcon } from '../components/Icons'
import RecurringSheet from '../components/RecurringSheet'
import { Card, Segmented } from '../components/ui'
import { DEFAULT_ALERT_DAYS } from '../lib/alerts'
import { db, type Recurring as R } from '../db/db'
import { friendlyDate } from '../lib/dates'
import { formatMoney } from '../lib/money'
import { nextDueDate } from '../lib/recurring'
import { useSettings } from '../lib/useSettings'

export default function Recurring() {
  const settings = useSettings()
  const bills = useLiveQuery(() => db.recurring.toArray())
  const categories = useLiveQuery(() => db.categories.toArray())
  const [editing, setEditing] = useState<R | 'new' | null>(null)

  if (!settings || !bills) return null
  const categoryById = new Map(categories?.map((c) => [c.id!, c]))
  const monthlyTotal = bills.filter((b) => b.active && b.kind === 'expense').reduce((s, b) => s + b.amount, 0)

  return (
    <>
      <header className="mb-4 flex items-center gap-2">
        <Link to="/settings" aria-label="Back" className="-ml-2 rounded-full p-2 hover:bg-slate-200 dark:hover:bg-slate-800"><BackIcon /></Link>
        <h1 className="text-[1.9rem] leading-tight font-bold">Recurring bills</h1>
      </header>
      <p className="mb-4 text-sm text-slate-500 dark:text-slate-400">
        These are added to your transactions automatically each month on their day. Total bills: <b>{formatMoney(monthlyTotal, settings.currency)}</b> a month.
      </p>

      {/* How early the Home screen warns about a bill (this phone only) */}
      <Card className="mb-4">
        <p className="mb-2 text-sm font-medium">🔔 Remind me on Home before a bill is due</p>
        <Segmented
          full
          value={String(settings.billAlertDays ?? DEFAULT_ALERT_DAYS)}
          onChange={(v) => db.settings.update('app', { billAlertDays: Number(v) })}
          options={[{ value: '0', label: 'Off' }, { value: '1', label: '1 day' }, { value: '3', label: '3 days' }, { value: '5', label: '5 days' }, { value: '7', label: '1 week' }]}
        />
      </Card>

      {bills.length > 0 && (
        <Card flush className="mb-4 divide-y divide-slate-100 dark:divide-slate-800">
          {bills.map((b) => {
            const c = categoryById.get(b.categoryId)
            return (
              <button key={b.id} onClick={() => setEditing(b)} className={`flex w-full items-center gap-3 px-5 py-4 text-left hover:bg-slate-50 dark:hover:bg-slate-800/50 ${b.active ? '' : 'opacity-50'}`}>
                <span className="grid h-10 w-10 shrink-0 place-items-center rounded-2xl text-xl" style={{ background: (c?.color ?? '#64748b') + '22' }}>{c?.icon}</span>
                <span className="min-w-0 flex-1">
                  <span className="block truncate font-medium">{b.name}</span>
                  <span className="block text-xs text-slate-500 dark:text-slate-400">
                    {b.active ? `Day ${b.dayOfMonth} · next ${friendlyDate(nextDueDate(b))}` : 'Paused'}
                  </span>
                </span>
                <span className={`font-semibold tabular-nums ${b.kind === 'income' ? 'text-emerald-600 dark:text-emerald-400' : ''}`}>
                  {formatMoney(b.amount, settings.currency)}
                </span>
              </button>
            )
          })}
        </Card>
      )}

      <button onClick={() => setEditing('new')} className="w-full rounded-2xl border-2 border-dashed border-slate-300 py-3 font-semibold text-slate-500 dark:border-slate-700 dark:text-slate-400">
        + New recurring bill
      </button>

      {editing && <RecurringSheet bill={editing === 'new' ? undefined : editing} onClose={() => setEditing(null)} />}
    </>
  )
}
