// Settings: change names, currency and theme, and see whether storage is protected.
import { useLiveQuery } from 'dexie-react-hooks'
import { useEffect, useRef, useState } from 'react'
import { Link } from 'react-router-dom'
import CategorySheet from '../components/CategorySheet'
import SyncCard from '../components/SyncCard'
import { BackIcon } from '../components/Icons'
import { Card, inputClass } from '../components/ui'
import { db, type Category, type Settings as S } from '../db/db'
import { exportBackup, exportCSV, readBackupFile, restoreBackup } from '../lib/backup'
import { CURRENCIES } from '../lib/money'
import { isStoragePersistent, requestPersistentStorage } from '../lib/storage'
import { isSyncOn, turnSyncOff, useSyncStatus } from '../lib/sync'
import { useSettings } from '../lib/useSettings'

export default function Settings() {
  const settings = useSettings()
  const sync = useSyncStatus()
  const [persistent, setPersistent] = useState<boolean | null>(null)
  // Income categories are managed here (expense categories live on the Budget tab).
  const incomeCategories = useLiveQuery(() => db.categories.where('kind').equals('income').filter((c) => !c.archived).sortBy('order'))
  const [editingCategory, setEditingCategory] = useState<Category | 'new' | null>(null)
  const fileInput = useRef<HTMLInputElement>(null)
  const [backupMessage, setBackupMessage] = useState('')

  useEffect(() => {
    isStoragePersistent().then(setPersistent)
  }, [])

  if (!settings) return null

  // Save one changed field straight to the database.
  const update = (changes: Partial<S>) => db.settings.update('app', changes)

  // Runs after a file is picked with "Import backup".
  async function onImportFile(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0]
    e.target.value = '' // lets you pick the same file again later
    if (!file) return
    try {
      const { backup, count } = await readBackupFile(file)
      const when = backup.exportedAt ? new Date(backup.exportedAt).toLocaleString() : 'an unknown date'
      const synced = isSyncOn() ? "\n\nSync is on, so the other phone will be replaced with this backup too." : ''
      if (!confirm(`Restore this backup from ${when} with ${count} transactions?\n\nEverything currently on this device will be REPLACED.${synced}`)) return
      await restoreBackup(backup)
      setBackupMessage(`✅ Restored ${count} transactions.`)
    } catch (err) {
      setBackupMessage(`⚠️ ${(err as Error).message}`)
    }
  }

  async function eraseEverything() {
    const synced = isSyncOn() ? '\n\nSync will be turned off on this phone. The other phone keeps its data, and you can turn sync back on later to get everything back.' : ''
    if (!confirm(`Erase ALL data on this device and start over? This cannot be undone.${synced}`)) return
    turnSyncOff()
    await db.delete() // removes the whole database
    location.reload() // reopening the app recreates it empty
  }

  return (
    <>
      <header className="mb-4 flex items-center gap-2">
        <Link to="/" aria-label="Back" className="-ml-2 rounded-full p-2 hover:bg-slate-200 dark:hover:bg-slate-800">
          <BackIcon />
        </Link>
        <h1 className="text-[1.9rem] leading-tight font-bold">Settings</h1>
      </header>

      <div className="space-y-4">
        <Card className="space-y-4">
          <h2 className="font-semibold">People</h2>
          <input className={inputClass} defaultValue={settings.personA} onBlur={(e) => e.target.value.trim() && update({ personA: e.target.value.trim() })} />
          <input className={inputClass} defaultValue={settings.personB} onBlur={(e) => e.target.value.trim() && update({ personB: e.target.value.trim() })} />
        </Card>

        <Card className="space-y-4">
          <h2 className="font-semibold">Currency</h2>
          <select className={inputClass} value={settings.currency} onChange={(e) => update({ currency: e.target.value })}>
            {CURRENCIES.map((c) => (
              <option key={c.code} value={c.code}>{c.label}</option>
            ))}
          </select>
        </Card>

        <Card className="space-y-4">
          <h2 className="font-semibold">Appearance</h2>
          <div className="grid grid-cols-3 gap-2 rounded-2xl bg-slate-100 p-1 dark:bg-slate-800">
            {(['system', 'light', 'dark'] as const).map((t) => (
              <button
                key={t}
                onClick={() => update({ theme: t })}
                className={`rounded-xl py-2 text-sm font-medium capitalize ${
                  settings.theme === t ? 'bg-white shadow-sm dark:bg-slate-950' : 'text-slate-500 dark:text-slate-400'
                }`}
              >
                {t === 'system' ? 'Automatic' : t}
              </button>
            ))}
          </div>
        </Card>

        <SyncCard />

        <Link to="/banks" className="flex items-center gap-3 rounded-3xl bg-white p-5 shadow-sm dark:bg-slate-900">
          <span className="text-2xl">🏦</span>
          <span className="flex-1">
            <span className="block font-semibold">Linked banks</span>
            <span className="block text-sm text-slate-500 dark:text-slate-400">Add transactions from your bank automatically (with Plaid)</span>
          </span>
          <span className="text-slate-400">›</span>
        </Link>

        <Link to="/recurring" className="flex items-center gap-3 rounded-3xl bg-white p-5 shadow-sm dark:bg-slate-900">
          <span className="text-2xl">🔁</span>
          <span className="flex-1">
            <span className="block font-semibold">Recurring bills</span>
            <span className="block text-sm text-slate-500 dark:text-slate-400">Rent, phone, subscriptions that add themselves each month</span>
          </span>
          <span className="text-slate-400">›</span>
        </Link>

        <Card className="space-y-2">
          <h2 className="font-semibold">Income categories</h2>
          <p className="text-sm text-slate-500 dark:text-slate-400">
            Expense categories and their budgets are on the Budget tab. Enter what you each earn on{' '}
            <Link to="/income" className="font-semibold text-indigo-600 dark:text-indigo-400">Monthly income</Link>.
          </p>
          <div className="flex flex-wrap gap-2">
            {incomeCategories?.map((c) => (
              <button key={c.id} onClick={() => setEditingCategory(c)} className="rounded-2xl bg-slate-100 px-3 py-2 text-sm font-medium dark:bg-slate-800">
                {c.icon} {c.name}
              </button>
            ))}
            <button onClick={() => setEditingCategory('new')} className="rounded-2xl border-2 border-dashed border-slate-300 px-3 py-1.5 text-sm font-medium text-slate-500 dark:border-slate-700">
              + New
            </button>
          </div>
        </Card>

        <Card className="space-y-3">
          <h2 className="font-semibold">Backup &amp; restore</h2>
          <p className="text-sm text-slate-500 dark:text-slate-400">
            {sync.on ? 'Your data is on both phones, but a backup is still a good safety net.' : 'Your data only lives on this device.'} Save a backup now and then (to Files, iCloud Drive, OneDrive or email) so you can restore it if the device is lost or reset.
          </p>
          <p className="text-sm">
            Last backup: <b>{settings.lastBackupAt ? new Date(settings.lastBackupAt).toLocaleDateString(undefined, { dateStyle: 'medium' }) : 'never'}</b>
          </p>
          <div className="grid gap-2 sm:grid-cols-3">
            <button onClick={() => exportBackup().then((ok) => ok && setBackupMessage('✅ Backup saved.'))} className="rounded-2xl bg-indigo-600 py-3 font-semibold text-white">
              Export backup
            </button>
            <button onClick={() => fileInput.current?.click()} className="rounded-2xl bg-slate-100 py-3 font-semibold dark:bg-slate-800">
              Import backup
            </button>
            <button onClick={() => exportCSV()} className="rounded-2xl bg-slate-100 py-3 font-semibold dark:bg-slate-800">
              Export to CSV
            </button>
          </div>
          {/* Hidden file picker used by "Import backup" */}
          <input ref={fileInput} type="file" accept=".json,application/json" className="hidden" onChange={onImportFile} />
          {backupMessage && <p className="text-sm">{backupMessage}</p>}
        </Card>

        <Card className="space-y-2">
          <h2 className="font-semibold">Storage</h2>
          <p className="text-sm text-slate-500 dark:text-slate-400">
            {persistent === null
              ? 'Checking…'
              : persistent
                ? '✅ This device has agreed to keep your data permanently.'
                : '⚠️ The browser has not promised to keep your data yet. Installing the app to your Home Screen or desktop, and making backups, helps.'}
          </p>
          {persistent === false && (
            <button className="text-sm font-semibold text-indigo-600 dark:text-indigo-400" onClick={() => requestPersistentStorage().then(setPersistent)}>
              Ask again
            </button>
          )}
        </Card>

        <Card className="space-y-2">
          <h2 className="font-semibold text-red-600">Danger zone</h2>
          <button onClick={eraseEverything} className="w-full rounded-2xl border border-red-200 py-3 font-semibold text-red-600 dark:border-red-900">
            Erase all data
          </button>
        </Card>
      </div>

      {editingCategory && (
        <CategorySheet
          category={editingCategory === 'new' ? undefined : editingCategory}
          kind="income"
          onClose={() => setEditingCategory(null)}
        />
      )}
    </>
  )
}
