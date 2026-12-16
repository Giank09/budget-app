// Budget tab. For now it lists the example categories so you can see the database works.
// Progress bars and colors come in Phase 3.
import { useLiveQuery } from 'dexie-react-hooks'
import { Card, ScreenHeader } from '../components/ui'
import { db } from '../db/db'
import { formatMoney } from '../lib/money'
import { useSettings } from '../lib/useSettings'

export default function Budget() {
  const settings = useSettings()
  const categories = useLiveQuery(() => db.categories.where('kind').equals('expense').sortBy('order'))
  const currency = settings?.currency ?? 'USD'

  return (
    <>
      <ScreenHeader title="Budget" />
      <Card className="divide-y divide-slate-100 p-0 dark:divide-slate-800">
        {categories?.map((c) => (
          <div key={c.id} className="flex items-center gap-3 px-5 py-4">
            <span className="grid h-10 w-10 place-items-center rounded-2xl text-xl" style={{ background: c.color + '22' }}>
              {c.icon}
            </span>
            <span className="flex-1 font-medium">{c.name}</span>
            <span className="text-slate-500 dark:text-slate-400">
              {c.budget ? `${formatMoney(c.budget, currency)} / mo` : 'No budget'}
            </span>
          </div>
        ))}
      </Card>
    </>
  )
}
