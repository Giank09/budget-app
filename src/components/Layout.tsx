// The frame around every screen:
// - On phones: a bottom tab bar with a round "+" button in the middle.
// - On wide screens (iPad landscape, laptops): a left sidebar instead.
import { useState } from 'react'
import { NavLink, Outlet } from 'react-router-dom'
import { BudgetIcon, GoalIcon, HomeIcon, ListIcon, PlusIcon } from './Icons'
import type { Transaction } from '../db/db'
import { QuickAddContext } from '../lib/quickAdd'
import QuickAddSheet from './QuickAddSheet'

const tabs = [
  { to: '/', label: 'Home', Icon: HomeIcon },
  { to: '/budget', label: 'Budget', Icon: BudgetIcon },
  { to: '/transactions', label: 'Transactions', Icon: ListIcon },
  { to: '/goals', label: 'Goals', Icon: GoalIcon },
]

const extraLinks = [
  { to: '/income', label: 'Income', emoji: '💵' },
  { to: '/groceries', label: 'Groceries', emoji: '🛒' },
  { to: '/settle', label: 'Settle up', emoji: '🤝' },
  { to: '/summary', label: 'Monthly summary', emoji: '📊' },
  { to: '/trends', label: 'Spending trends', emoji: '📈' },
  { to: '/debts', label: 'Debt payoff', emoji: '💳' },
  { to: '/subscriptions', label: 'Subscriptions', emoji: '🔁' },
  { to: '/recurring', label: 'Recurring bills', emoji: '🧾' },
  { to: '/settings', label: 'Settings', emoji: '⚙️' },
]

export default function Layout() {
  // Is the quick-add sheet open? "editing" holds the transaction being edited, if any.
  const [addOpen, setAddOpen] = useState(false)
  const [editing, setEditing] = useState<Transaction | undefined>()

  function openQuickAdd(tx?: Transaction) {
    setEditing(tx)
    setAddOpen(true)
  }

  return (
    <QuickAddContext.Provider value={openQuickAdd}>
    <div className="flex h-full">
      {/* ---------- Sidebar (only on wide screens: "lg:" means 1024px and up) ---------- */}
      <aside className="hidden w-64 shrink-0 flex-col border-r border-slate-200 bg-slate-50 p-5 lg:flex dark:border-slate-800 dark:bg-slate-900">
        <div className="mb-8 flex items-center gap-2.5 font-display text-xl font-bold tracking-tight">
          <span className="grid h-9 w-9 place-items-center rounded-xl bg-honey text-lg text-slate-900">$</span>
          Our Budget
        </div>
        <button
          onClick={() => openQuickAdd()}
          className="mb-6 flex items-center justify-center gap-2 rounded-2xl bg-honey py-3 font-semibold text-slate-900 active:scale-[0.98]"
        >
          <PlusIcon className="h-5 w-5" /> Add transaction
        </button>
        <nav className="flex flex-col gap-1">
          {tabs.map(({ to, label, Icon }) => (
            <NavLink
              key={to}
              to={to}
              end={to === '/'}
              className={({ isActive }) =>
                `flex items-center gap-3 rounded-2xl px-4 py-3 font-medium ${
                  isActive
                    ? 'bg-white text-indigo-700 shadow-sm dark:bg-slate-800 dark:text-indigo-300'
                    : 'text-slate-600 hover:bg-slate-200/60 dark:text-slate-300 dark:hover:bg-slate-800'
                }`
              }
            >
              <Icon className="h-5 w-5" /> {label}
            </NavLink>
          ))}
          {/* Extra links only in the sidebar (on phones they're cards on Home) */}
          {extraLinks.map(({ to, label, emoji }) => (
            <NavLink
              key={to}
              to={to}
              className={({ isActive }) =>
                `flex items-center gap-3 rounded-2xl px-4 py-3 font-medium ${
                  isActive
                    ? 'bg-white text-indigo-700 shadow-sm dark:bg-slate-800 dark:text-indigo-300'
                    : 'text-slate-600 hover:bg-slate-200/60 dark:text-slate-300 dark:hover:bg-slate-800'
                }`
              }
            >
              <span className="w-5 text-center">{emoji}</span> {label}
            </NavLink>
          ))}
        </nav>
      </aside>

      {/* ---------- The current screen ---------- */}
      <main className="pt-safe flex-1 overflow-y-auto">
        {/* pb-28 leaves room for the bottom bar on phones */}
        <div className="mx-auto max-w-3xl px-4 pt-6 pb-28 lg:px-8 lg:pb-10">
          <Outlet />
        </div>
      </main>

      {/* ---------- Bottom tab bar (only on smaller screens) ---------- */}
      <nav className="pb-safe fixed inset-x-0 bottom-0 border-t border-slate-200 bg-slate-50/90 backdrop-blur lg:hidden dark:border-slate-800 dark:bg-slate-900/90">
        <div className="mx-auto grid max-w-lg grid-cols-5 items-end">
          {tabs.slice(0, 2).map((t) => (
            <TabLink key={t.to} {...t} />
          ))}
          {/* The big round "+" in the middle */}
          <div className="flex justify-center">
            <button
              onClick={() => openQuickAdd()}
              aria-label="Add transaction"
              className="-mt-6 grid h-16 w-16 place-items-center rounded-full bg-honey text-slate-900 shadow-lg shadow-amber-900/20 ring-4 ring-slate-50 dark:ring-slate-900 active:scale-95"
            >
              <PlusIcon className="h-8 w-8" />
            </button>
          </div>
          {tabs.slice(2).map((t) => (
            <TabLink key={t.to} {...t} />
          ))}
        </div>
      </nav>

      {/* "key" makes the form start fresh each time it opens */}
      {addOpen && <QuickAddSheet key={editing?.id ?? 'new'} editing={editing} onClose={() => setAddOpen(false)} />}
    </div>
    </QuickAddContext.Provider>
  )
}

// One tab in the bottom bar.
function TabLink({ to, label, Icon }: (typeof tabs)[number]) {
  return (
    <NavLink
      to={to}
      end={to === '/'}
      className={({ isActive }) =>
        `flex flex-col items-center gap-1 py-2 text-[11px] font-medium ${
          isActive ? 'font-semibold text-indigo-600 dark:text-indigo-300' : 'text-slate-500 dark:text-slate-400'
        }`
      }
    >
      <Icon />
      {label}
    </NavLink>
  )
}
