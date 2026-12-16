// The "Sync with your partner" card on the Settings screen.
import { useEffect, useState } from 'react'
import { getServer, saveServer } from '../lib/bank'
import { syncNow, turnSyncOff, turnSyncOn, useSyncStatus } from '../lib/sync'
import { Card, Field, inputClass, primaryButton } from './ui'

// "just now", "5 min ago", "3 h ago", or a date.
function ago(time: number | null) {
  if (!time) return 'not yet'
  const min = Math.round((Date.now() - time) / 60_000)
  if (min < 1) return 'just now'
  if (min < 60) return `${min} min ago`
  if (min < 24 * 60) return `${Math.round(min / 60)} h ago`
  return new Date(time).toLocaleDateString()
}

export default function SyncCard() {
  const status = useSyncStatus()
  const [passphrase, setPassphrase] = useState(getServer().passphrase)
  const [working, setWorking] = useState(false)
  const [message, setMessage] = useState('')
  const [, tick] = useState(0)

  // Refresh "x min ago" every half minute.
  useEffect(() => {
    const t = setInterval(() => tick((n) => n + 1), 30_000)
    return () => clearInterval(t)
  }, [])

  async function start() {
    setWorking(true)
    setMessage('')
    saveServer(getServer().url, passphrase)
    const result = await turnSyncOn()
    if (result.error) {
      turnSyncOff()
      setMessage(`⚠️ ${result.error}`)
    } else {
      setMessage(`✅ Sync is on. Everything on this phone was merged with what's shared. Now turn it on on the other phone too.`)
    }
    setWorking(false)
  }

  if (!status.on) {
    return (
      <Card className="space-y-3">
        <h2 className="font-semibold">🔄 Sync both phones</h2>
        <p className="text-sm text-slate-500 dark:text-slate-400">
          Share one budget between both phones: whatever one of you adds or changes shows up on the other phone within a minute. Nothing on this phone is deleted when you turn it on: it's merged with what's already shared. Your data is locked with your passphrase before it leaves the phone.
        </p>
        <Field label="Passphrase (the same one on both phones)">
          <input className={inputClass} type="password" value={passphrase} onChange={(e) => setPassphrase(e.target.value)} autoCapitalize="none" autoCorrect="off" />
        </Field>
        <button className={primaryButton} disabled={!passphrase.trim() || working} onClick={start}>
          {working ? 'Turning on…' : 'Turn on sync'}
        </button>
        {message && <p className="text-sm">{message}</p>}
      </Card>
    )
  }

  return (
    <Card className="space-y-3">
      <h2 className="font-semibold">🔄 Sync both phones</h2>
      <p className="text-sm">
        {status.busy ? 'Syncing…' : status.error ? `⚠️ ${status.error}` : `✅ On · last synced ${ago(status.lastAt)}`}
      </p>
      {message && !status.error && <p className="text-sm text-slate-500 dark:text-slate-400">{message}</p>}
      <div className="grid grid-cols-2 gap-2">
        <button onClick={() => syncNow()} disabled={status.busy} className="rounded-2xl bg-slate-100 py-3 font-semibold disabled:opacity-40 dark:bg-slate-800">
          Sync now
        </button>
        <button
          onClick={() => {
            if (confirm(`Stop syncing this phone? Its data stays here, but changes will no longer go to the other phone or come from it.`)) {
              turnSyncOff()
              setMessage('')
            }
          }}
          className="rounded-2xl bg-slate-100 py-3 font-semibold dark:bg-slate-800"
        >
          Turn off
        </button>
      </div>
    </Card>
  )
}
