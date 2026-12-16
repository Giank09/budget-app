// Goals tab: shared savings goals with a progress bar, target date,
// and how much you need to put aside each month to get there on time.
import { useLiveQuery } from 'dexie-react-hooks'
import { useState } from 'react'
import { GoalMoneySheet, GoalSheet } from '../components/GoalSheet'
import { Card, ProgressBar, ScreenHeader } from '../components/ui'
import { db, type Goal } from '../db/db'
import { todayISO } from '../lib/dates'
import { formatMoney } from '../lib/money'
import { useSettings } from '../lib/useSettings'

// Months from now until the target date, counting the current month. At least 1.
function monthsUntil(targetDate: string) {
  const [ty, tm] = targetDate.split('-').map(Number)
  const [y, m] = todayISO().split('-').map(Number)
  return Math.max(1, (ty - y) * 12 + (tm - m) + 1)
}

export default function Goals() {
  const settings = useSettings()
  const goals = useLiveQuery(() => db.goals.orderBy('id').toArray())
  const [editing, setEditing] = useState<Goal | 'new' | null>(null)
  const [adding, setAdding] = useState<Goal | null>(null)

  if (!settings || !goals) return null
  const money = (c: number) => formatMoney(c, settings.currency)
  const totalSaved = goals.reduce((s, g) => s + g.saved, 0)

  return (
    <>
      <ScreenHeader
        title="Goals"
        right={<button onClick={() => setEditing('new')} className="rounded-xl bg-indigo-600 px-3 py-1.5 text-sm font-semibold text-white">+ New goal</button>}
      />

      {goals.length === 0 ? (
        <Card className="text-center text-slate-500 dark:text-slate-400">
          <div className="mb-2 text-4xl">🎯</div>
          <p>Save up together for a trip, a ring or an emergency fund.</p>
          <button onClick={() => setEditing('new')} className="mt-3 font-semibold text-indigo-600 dark:text-indigo-400">Create your first goal</button>
        </Card>
      ) : (
        <>
          <p className="mb-4 text-sm text-slate-500 dark:text-slate-400">Saved across all goals: <b className="text-slate-900 dark:text-slate-100">{money(totalSaved)}</b></p>
          <div className="grid gap-4 md:grid-cols-2">
            {goals.map((g) => {
              const remaining = Math.max(0, g.target - g.saved)
              const done = remaining === 0
              const late = g.targetDate < todayISO() && !done
              const perMonth = Math.ceil(remaining / monthsUntil(g.targetDate))
              const pct = Math.min(100, Math.round((g.saved / g.target) * 100))
              return (
                <Card key={g.id}>
                  <div className="mb-3 flex items-start gap-3">
                    <span className="text-3xl">{g.icon}</span>
                    <div className="min-w-0 flex-1">
                      <h2 className="truncate font-semibold">{g.name}</h2>
                      <p className="text-xs text-slate-500 dark:text-slate-400">
                        by {new Date(g.targetDate + 'T00:00').toLocaleDateString(undefined, { month: 'short', day: 'numeric', year: 'numeric' })}
                      </p>
                    </div>
                    <button onClick={() => setEditing(g)} className="text-sm font-medium text-slate-500">Edit</button>
                  </div>
                  <div className="mb-1 flex items-end justify-between text-sm">
                    <span><b className="text-lg">{money(g.saved)}</b> <span className="text-slate-500 dark:text-slate-400">of {money(g.target)}</span></span>
                    <span className="font-semibold">{pct}%</span>
                  </div>
                  <ProgressBar value={g.saved} max={g.target} color={done ? 'bg-emerald-500' : 'bg-indigo-500'} />
                  <p className="mt-3 text-sm">
                    {done ? '🎉 Goal reached!' : late ? `⏰ Target date passed. ${money(remaining)} to go.` : <>Save <b>{money(perMonth)}</b> a month to make it</>}
                  </p>
                  <button onClick={() => setAdding(g)} className="mt-3 w-full rounded-2xl bg-indigo-50 py-2.5 font-semibold text-indigo-700 dark:bg-indigo-950 dark:text-indigo-300">
                    Add money
                  </button>
                </Card>
              )
            })}
          </div>
        </>
      )}

      {editing && <GoalSheet goal={editing === 'new' ? undefined : editing} onClose={() => setEditing(null)} />}
      {adding && <GoalMoneySheet goal={adding} onClose={() => setAdding(null)} />}
    </>
  )
}
