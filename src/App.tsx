// The top of the app. It decides what to show:
// 1. "Loading" while the database opens
// 2. The first-launch Setup screen if no names have been saved yet
// 3. Otherwise, the normal app with its tabs
import { useEffect } from 'react'
import { HashRouter, Route, Routes } from 'react-router-dom'
import Layout from './components/Layout'
import { runRecurringBills } from './lib/recurring'
import { applyTheme } from './lib/theme'
import { useSettings } from './lib/useSettings'
import Budget from './screens/Budget'
import CategoryDetail from './screens/CategoryDetail'
import Goals from './screens/Goals'
import Home from './screens/Home'
import Recurring from './screens/Recurring'
import Settings from './screens/Settings'
import SettleUp from './screens/SettleUp'
import Setup from './screens/Setup'
import Summary from './screens/Summary'
import Transactions from './screens/Transactions'

export default function App() {
  const settings = useSettings()
  const theme = settings?.theme ?? 'system'

  // Apply light/dark mode, and follow the device if "system" is picked.
  useEffect(() => {
    applyTheme(theme)
    const media = window.matchMedia('(prefers-color-scheme: dark)')
    const onChange = () => applyTheme(theme)
    media.addEventListener('change', onChange)
    return () => media.removeEventListener('change', onChange)
  }, [theme])

  // Add any recurring bills that are due, when the app opens and whenever
  // you switch back to it (e.g. it was left open overnight).
  const ready = !!settings
  useEffect(() => {
    if (!ready) return
    runRecurringBills()
    const onVisible = () => document.visibilityState === 'visible' && runRecurringBills()
    document.addEventListener('visibilitychange', onVisible)
    return () => document.removeEventListener('visibilitychange', onVisible)
  }, [ready])

  if (settings === undefined) return null // still loading (takes a split second)
  if (settings === null) return <Setup />

  // HashRouter keeps the screen name after a "#" in the address (e.g. #/budget).
  // That works on any free host without extra setup.
  return (
    <HashRouter>
      <Routes>
        <Route element={<Layout />}>
          <Route path="/" element={<Home />} />
          <Route path="/budget" element={<Budget />} />
          <Route path="/budget/:id" element={<CategoryDetail />} />
          <Route path="/transactions" element={<Transactions />} />
          <Route path="/goals" element={<Goals />} />
          <Route path="/settings" element={<Settings />} />
          <Route path="/settle" element={<SettleUp />} />
          <Route path="/summary" element={<Summary />} />
          <Route path="/recurring" element={<Recurring />} />
        </Route>
      </Routes>
    </HashRouter>
  )
}
