// First-launch screen: enter both names and pick a currency.
import { useState } from 'react'
import { db } from '../db/db'
import { seedCategories } from '../db/seed'
import { getServer, saveServer } from '../lib/bank'
import { CURRENCIES } from '../lib/money'
import { turnSyncOff, turnSyncOn } from '../lib/sync'
import { requestPersistentStorage } from '../lib/storage'
import { inputClass, primaryButton } from '../components/ui'

// Guess the currency from the device's region, e.g. "en-US" -> USD.
function guessCurrency() {
  const region = navigator.language.split('-')[1]
  const map: Record<string, string> = { US: 'USD', GB: 'GBP', CA: 'CAD', AU: 'AUD', MX: 'MXN', PH: 'PHP', IN: 'INR', JP: 'JPY', BR: 'BRL', CH: 'CHF', SE: 'SEK' }
  return map[region ?? ''] ?? (['DE', 'FR', 'ES', 'IT', 'NL', 'IE', 'PT', 'AT', 'BE', 'FI'].includes(region ?? '') ? 'EUR' : 'USD')
}

export default function Setup() {
  const [personA, setPersonA] = useState('')
  const [personB, setPersonB] = useState('')
  const [currency, setCurrency] = useState(guessCurrency)

  const [joining, setJoining] = useState(false)
  const [passphrase, setPassphrase] = useState(getServer().passphrase)
  const [joinStatus, setJoinStatus] = useState('')

  const ready = personA.trim() && personB.trim()

  // Second phone: download the shared budget instead of starting a new one.
  async function join() {
    setJoinStatus('Joining…')
    saveServer(getServer().url, passphrase)
    const result = await turnSyncOn()
    if (result.error) {
      turnSyncOff()
      setJoinStatus(`⚠️ ${result.error}`)
      return
    }
    if (!(await db.settings.get('app'))) {
      turnSyncOff()
      setJoinStatus('⚠️ Nothing is shared yet. On the other phone, open Settings and tap "Turn on sync" first, then try again.')
      return
    }
    // The shared settings arrived, so App.tsx switches to the main screens by itself.
    await requestPersistentStorage()
  }

  async function finish() {
    if (!ready) return
    await seedCategories()
    // Saving the settings row makes App.tsx switch to the main screens.
    await db.settings.put({
      id: 'app',
      personA: personA.trim(),
      personB: personB.trim(),
      currency,
      theme: 'system',
      createdAt: Date.now(),
    })
    await requestPersistentStorage()
  }

  return (
    <div className="pt-safe flex min-h-full items-center justify-center p-6">
      <div className="w-full max-w-md">
        <div className="mb-8 text-center">
          <div className="mx-auto mb-4 grid h-16 w-16 place-items-center rounded-2xl bg-honey font-display text-3xl font-bold text-slate-900">$</div>
          <h1 className="text-3xl font-bold">Welcome!</h1>
          <p className="mt-2 text-slate-500 dark:text-slate-400">
            Let's set up your shared budget.
          </p>
        </div>

        <div className="space-y-4 rounded-3xl bg-white p-6 shadow-sm dark:bg-slate-900">
          <label className="block">
            <span className="mb-1 block text-sm font-medium">Your name</span>
            <input className={inputClass} value={personA} onChange={(e) => setPersonA(e.target.value)} placeholder="e.g. Alex" autoFocus />
          </label>
          <label className="block">
            <span className="mb-1 block text-sm font-medium">Partner's name</span>
            <input className={inputClass} value={personB} onChange={(e) => setPersonB(e.target.value)} placeholder="e.g. Sam" />
          </label>
          <label className="block">
            <span className="mb-1 block text-sm font-medium">Currency</span>
            <select className={inputClass} value={currency} onChange={(e) => setCurrency(e.target.value)}>
              {CURRENCIES.map((c) => (
                <option key={c.code} value={c.code}>{c.label}</option>
              ))}
            </select>
          </label>
          <button className={primaryButton} disabled={!ready} onClick={finish}>
            Get started
          </button>
        </div>

        <div className="mt-4 rounded-3xl bg-white p-6 shadow-sm dark:bg-slate-900">
          {!joining ? (
            <button className="w-full text-center font-semibold text-indigo-600 dark:text-indigo-400" onClick={() => setJoining(true)}>
              Already using the app on your partner's phone? Join it
            </button>
          ) : (
            <div className="space-y-4">
              <p className="text-sm text-slate-500 dark:text-slate-400">
                Enter the passphrase you use on the other phone. Sync must be turned on there first (Settings → Sync both phones).
              </p>
              <label className="block">
                <span className="mb-1 block text-sm font-medium">Passphrase</span>
                <input className={inputClass} type="password" value={passphrase} onChange={(e) => setPassphrase(e.target.value)} autoCapitalize="none" autoCorrect="off" />
              </label>
              <button className={primaryButton} disabled={!passphrase.trim() || joinStatus === 'Joining…'} onClick={join}>
                {joinStatus === 'Joining…' ? 'Joining…' : 'Join shared budget'}
              </button>
              {joinStatus && joinStatus !== 'Joining…' && <p className="text-sm">{joinStatus}</p>}
            </div>
          )}
        </div>
      </div>
    </div>
  )
}
