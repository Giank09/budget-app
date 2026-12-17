// The top of the app. It decides what to show:
// 1. "Loading" while the database opens
// 2. The first-launch Setup screen if no names have been saved yet
// 3. Otherwise, the normal app with its tabs
import { useEffect } from 'react'
import { HashRouter, Route, Routes } from 'react-router-dom'
import Layout from './components/Layout'
import { syncAllBanks } from './lib/bank'
import { runRecurringBills } from './lib/recurring'
import { startAutoSync, syncNow } from './lib/sync'
import { applyTheme } from './lib/theme'
import { useSettings } from './lib/useSettings'
import Banks from './screens/Banks'
import Budget from './screens/Budget'
import Debts from './screens/Debts'
import CategoryDetail from './screens/CategoryDetail'
import Goals from './screens/Goals'
import Groceries from './screens/Groceries'
import GroceryListScreen from './screens/GroceryListScreen'
import Home from './screens/Home'
import Income from './screens/Income'
import Recurring from './screens/Recurring'
import Settings from './screens/Settings'
import SettleUp from './screens/SettleUp'
import Setup from './screens/Setup'
import Subscriptions from './screens/Subscriptions'
import Summary from './screens/Summary'
import Transactions from './screens/Transactions'
import Trends from './screens/Trends'

// Keep the two phones in sync in the background (does nothing until sync is turned on).
startAutoSync()

// Coming back from a bank's website after linking: open the Linked banks screen to finish.
if (new URLSearchParams(location.search).has('oauth_state_id') && !location.hash.startsWith('#/banks')) {
  location.hash = '#/banks'
}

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
    // Get the other phone's changes first (so neither phone adds the same bill or bank charge again),
    // then recurring bills, so a bank charge for the same bill is matched instead of added twice,
    // then send what's new.
    const refresh = () =>
      syncNow()
        .then(() => runRecurringBills())
        .then(() => syncAllBanks())
        .then(() => syncNow())
    refresh()
    const onVisible = () => document.visibilityState === 'visible' && refresh()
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
          <Route path="/trends" element={<Trends />} />
          <Route path="/debts" element={<Debts />} />
          <Route path="/subscriptions" element={<Subscriptions />} />
          <Route path="/banks" element={<Banks />} />
          <Route path="/income" element={<Income />} />
          <Route path="/groceries" element={<Groceries />} />
          <Route path="/groceries/:id" element={<GroceryListScreen />} />
        </Route>
      </Routes>
    </HashRouter>
  )
}
