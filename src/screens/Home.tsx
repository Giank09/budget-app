// Home tab. In Phase 3 this gets the "Left to spend" number, the ring and recent transactions.
import { Link } from 'react-router-dom'
import { GearIcon } from '../components/Icons'
import { ComingSoon } from '../components/ui'
import { useSettings } from '../lib/useSettings'

export default function Home() {
  const settings = useSettings()
  return (
    <>
      <header className="mb-6 flex items-center justify-between">
        <div>
          <p className="text-sm text-slate-500 dark:text-slate-400">Hi there 👋</p>
          <h1 className="text-2xl font-bold">
            {settings?.personA} & {settings?.personB}
          </h1>
        </div>
        <Link to="/settings" aria-label="Settings" className="grid h-11 w-11 place-items-center rounded-full bg-white shadow-sm dark:bg-slate-900">
          <GearIcon className="h-5 w-5" />
        </Link>
      </header>
      <ComingSoon phase={3} what="The monthly dashboard" />
    </>
  )
}
