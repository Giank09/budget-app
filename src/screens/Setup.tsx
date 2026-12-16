// First-launch screen: enter both names and pick a currency.
import { useState } from 'react'
import { db } from '../db/db'
import { seedCategories } from '../db/seed'
import { CURRENCIES } from '../lib/money'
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

  const ready = personA.trim() && personB.trim()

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
            Let's set up your shared budget. Everything stays on this device.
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
      </div>
    </div>
  )
}
