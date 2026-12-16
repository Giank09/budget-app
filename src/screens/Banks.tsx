// Linked banks (opened from Settings). Link a bank with Plaid, see its status,
// choose which accounts count, sync, reconnect or remove it.
import { useLiveQuery } from 'dexie-react-hooks'
import { useEffect, useState } from 'react'
import { Link } from 'react-router-dom'
import { BackIcon } from '../components/Icons'
import { Card, Field, Segmented, Sheet, inputClass, primaryButton } from '../components/ui'
import { db, type BankItem, type Person } from '../db/db'
import {
  finishBankRedirect,
  getServer,
  isServerSet,
  linkBank,
  reconnectBank,
  removeBank,
  saveServer,
  syncBank,
  testServer,
  type SyncResult,
} from '../lib/bank'
import { useSettings } from '../lib/useSettings'

const FREE_SLOTS = 10

function describe(r: SyncResult | null) {
  if (!r) return ''
  const parts = [`Added ${r.added} new transaction${r.added === 1 ? '' : 's'}`]
  if (r.matched) parts.push(`matched ${r.matched} you'd already entered`)
  if (r.skipped) parts.push(`skipped ${r.skipped} transfer${r.skipped === 1 ? '' : 's'} and card payment${r.skipped === 1 ? '' : 's'}`)
  return `✅ ${parts.join(', ')}.${r.stillLoading ? ' Your bank is still sending older history; it will arrive on the next sync.' : ''}`
}

export default function Banks() {
  const settings = useSettings()
  const items = useLiveQuery(() => db.bankItems.orderBy('id').toArray())
  const [serverReady, setServerReady] = useState(isServerSet())
  const [serverEnv, setServerEnv] = useState<'sandbox' | 'production' | null>(null)
  const [linking, setLinking] = useState(false)
  const [busy, setBusy] = useState('')
  const [message, setMessage] = useState('')

  // Coming back from a bank's own website? Finish linking first.
  useEffect(() => {
    finishBankRedirect()
      .then(async (item) => {
        if (item) setMessage(describe(await syncBank(item)))
      })
      .catch((e) => setMessage(`⚠️ ${(e as Error).message}`))
  }, [])

  useEffect(() => {
    if (serverReady) testServer().then(setServerEnv, () => setServerEnv(null))
  }, [serverReady])

  if (!settings || !items) return null
  const names = { A: settings.personA, B: settings.personB }
  const realUsed = items.filter((i) => i.env === 'production').length

  // Runs a button's action with a "working…" label and shows any error.
  async function run(label: string, action: () => Promise<string | void>) {
    setBusy(label)
    setMessage('')
    try {
      const done = await action()
      if (done) setMessage(done)
    } catch (e) {
      setMessage(`⚠️ ${(e as Error).message}`)
    } finally {
      setBusy('')
    }
  }

  async function startLink(owner: Person, split: BankItem['split']) {
    setLinking(false)
    await run('link', async () => {
      const item = await linkBank(owner, split)
      if (!item) return
      // Same bank linked twice for the same person uses a second slot: warn about it.
      const twin = items!.find((i) => i.institution === item.institution && i.owner === owner && i.env === item.env)
      const warn = twin && item.env === 'production' ? ` Note: ${item.institution} was already linked for ${names[owner]}, so this used another slot.` : ''
      return `${describe(await syncBank(item))}${warn}`
    })
  }

  return (
    <>
      <header className="mb-4 flex items-center gap-2">
        <Link to="/settings" aria-label="Back" className="-ml-2 rounded-full p-2 hover:bg-slate-200 dark:hover:bg-slate-800"><BackIcon /></Link>
        <h1 className="text-[1.9rem] leading-tight font-bold">Linked banks</h1>
      </header>
      <p className="mb-4 text-sm text-slate-500 dark:text-slate-400">
        Linked banks add your transactions automatically when you open the app. They pass through Plaid and your own small server on the way here, and are saved on this device only.
      </p>

      <div className="space-y-4">
        <ServerCard
          ready={serverReady}
          env={serverEnv}
          onSaved={(env) => {
            setServerReady(true)
            setServerEnv(env)
          }}
        />

        {serverReady && (
          <>
            {items.map((item) => (
              <BankCard key={item.id} item={item} names={names} busy={busy} run={run} />
            ))}

            <button
              disabled={!!busy}
              onClick={() => setLinking(true)}
              className="w-full rounded-2xl border-2 border-dashed border-slate-300 py-3 font-semibold text-slate-500 disabled:opacity-40 dark:border-slate-700 dark:text-slate-400"
            >
              {busy === 'link' ? 'Linking…' : '+ Link a bank'}
            </button>
            <p className="text-center text-xs text-slate-500 dark:text-slate-400">
              {realUsed} of {FREE_SLOTS} free bank logins used on this device. Removing a bank does not give its slot back.
              {serverEnv === 'sandbox' && ' Test banks (Sandbox) don\'t use any.'}
            </p>
          </>
        )}

        {message && <p className="text-sm">{message}</p>}
      </div>

      {linking && <LinkSheet names={names} onCancel={() => setLinking(false)} onGo={startLink} />}
    </>
  )
}

// Where this device finds your server, and the passphrase that lets it in.
function ServerCard({ ready, env, onSaved }: { ready: boolean; env: 'sandbox' | 'production' | null; onSaved: (env: 'sandbox' | 'production') => void }) {
  const [editing, setEditing] = useState(!ready)
  const [url, setUrl] = useState(getServer().url)
  const [passphrase, setPassphrase] = useState(getServer().passphrase)
  const [status, setStatus] = useState('')

  async function save() {
    const old = getServer()
    saveServer(url, passphrase)
    setStatus('Checking…')
    try {
      const e = await testServer()
      setStatus('')
      setEditing(false)
      onSaved(e)
    } catch (err) {
      saveServer(old.url, old.passphrase) // keep the last working settings
      setStatus(`⚠️ ${(err as Error).message}`)
    }
  }

  if (!editing) {
    return (
      <Card className="flex items-center justify-between gap-3">
        <div className="min-w-0">
          <h2 className="font-semibold">Your server</h2>
          <p className="truncate text-sm text-slate-500 dark:text-slate-400">
            {env === null ? 'Not reachable right now' : env === 'sandbox' ? '✅ Connected · test mode (fake banks)' : '✅ Connected · real banks'}
          </p>
        </div>
        <button onClick={() => setEditing(true)} className="text-sm font-semibold text-indigo-600 dark:text-indigo-400">Change</button>
      </Card>
    )
  }
  return (
    <Card className="space-y-3">
      <h2 className="font-semibold">Connect to your server</h2>
      <p className="text-sm text-slate-500 dark:text-slate-400">Enter your server's address and the passphrase you saved in Cloudflare. This is only stored on this device.</p>
      <Field label="Server address">
        <input className={inputClass} value={url} onChange={(e) => setUrl(e.target.value)} placeholder="https://budget-bank.yourname.workers.dev" autoCapitalize="none" autoCorrect="off" />
      </Field>
      <Field label="Passphrase">
        <input className={inputClass} type="password" value={passphrase} onChange={(e) => setPassphrase(e.target.value)} autoCapitalize="none" autoCorrect="off" />
      </Field>
      <button className={primaryButton} disabled={!url.trim() || !passphrase.trim() || status === 'Checking…'} onClick={save}>
        Save and test
      </button>
      {status && <p className="text-sm">{status}</p>}
    </Card>
  )
}

function BankCard({ item, names, busy, run }: {
  item: BankItem
  names: Record<Person, string>
  busy: string
  run: (label: string, action: () => Promise<string | void>) => Promise<void>
}) {
  const key = `item-${item.id}`
  const update = (changes: Partial<BankItem>) => db.bankItems.update(item.id!, changes)
  return (
    <Card className="space-y-3">
      <div className="flex items-start justify-between gap-3">
        <div className="min-w-0">
          <h2 className="truncate font-semibold">
            🏦 {item.institution} {item.env === 'sandbox' && <span className="ml-1 rounded-lg bg-amber-100 px-1.5 py-0.5 text-xs font-medium text-amber-800 dark:bg-amber-900 dark:text-amber-200">Test</span>}
          </h2>
          <p className="text-sm text-slate-500 dark:text-slate-400">
            {names[item.owner]}'s bank · {item.lastSyncAt ? `synced ${new Date(item.lastSyncAt).toLocaleString(undefined, { dateStyle: 'medium', timeStyle: 'short' })}` : 'not synced yet'}
          </p>
        </div>
        {item.status === 'ok' && (
          <button
            disabled={!!busy}
            onClick={() => run(key, async () => {
              const r = await syncBank(item)
              const after = await db.bankItems.get(item.id!)
              return after?.status === 'ok' ? (r ? `${item.institution}: ${describe(r)}` : '⚠️ No internet connection right now.') : undefined
            })}
            className="shrink-0 rounded-xl bg-slate-100 px-3 py-1.5 text-sm font-semibold disabled:opacity-40 dark:bg-slate-800"
          >
            {busy === key ? 'Syncing…' : 'Sync now'}
          </button>
        )}
      </div>

      {item.status !== 'ok' && (
        <div className="space-y-2 rounded-2xl bg-amber-50 p-3 text-sm text-amber-900 dark:bg-amber-950 dark:text-amber-100">
          <p>⚠️ {item.statusMessage ?? 'Something went wrong with this bank.'}</p>
          <div className="flex gap-2">
            {item.status === 'reconnect' ? (
              <button
                disabled={!!busy}
                onClick={() => run(key, async () => ((await reconnectBank(item)) ? describe(await syncBank({ ...item, status: 'ok' })) : undefined))}
                className="rounded-xl bg-amber-600 px-3 py-1.5 font-semibold text-white disabled:opacity-40"
              >
                Reconnect
              </button>
            ) : (
              <button
                disabled={!!busy}
                onClick={() => run(key, async () => describe(await syncBank(item)) || undefined)}
                className="rounded-xl bg-amber-600 px-3 py-1.5 font-semibold text-white disabled:opacity-40"
              >
                Try again
              </button>
            )}
          </div>
        </div>
      )}
      {item.status === 'ok' && item.statusMessage && <p className="text-sm text-slate-500 dark:text-slate-400">{item.statusMessage}</p>}

      <div>
        <p className="mb-1 text-sm font-medium">Count its spending as</p>
        <Segmented
          full
          value={item.split}
          onChange={(split) => update({ split })}
          options={[
            { value: 'A', label: names.A },
            { value: 'B', label: names.B },
            { value: 'ours', label: 'Ours' },
          ]}
        />
      </div>

      {item.accounts.length > 0 && (
        <div className="space-y-1">
          <p className="text-sm font-medium">Accounts to include</p>
          {item.accounts.map((a) => (
            <label key={a.id} className="flex items-center gap-3 py-1 text-sm">
              <input
                type="checkbox"
                className="h-5 w-5 accent-indigo-600"
                checked={a.include}
                onChange={(e) => update({ accounts: item.accounts.map((x) => (x.id === a.id ? { ...x, include: e.target.checked } : x)) })}
              />
              <span className="flex-1">{a.name}{a.mask ? ` ••${a.mask}` : ''}</span>
            </label>
          ))}
        </div>
      )}

      <button
        disabled={!!busy}
        onClick={() => {
          const slotNote = item.env === 'production' ? '\n\nOn the free Plaid plan this does NOT give the slot back.' : ''
          if (confirm(`Remove ${item.institution}? Transactions already added stay.${slotNote}`)) run(key, async () => {
            await removeBank(item)
            return `Removed ${item.institution}.`
          })
        }}
        className="text-sm font-semibold text-red-600 disabled:opacity-40"
      >
        Remove bank
      </button>
    </Card>
  )
}

// Asks whose bank it is before opening Plaid.
function LinkSheet({ names, onCancel, onGo }: {
  names: Record<Person, string>
  onCancel: () => void
  onGo: (owner: Person, split: BankItem['split']) => void
}) {
  const [owner, setOwner] = useState<Person>((localStorage.getItem('lastPaidBy') as Person) || 'A')
  const [split, setSplit] = useState<BankItem['split'] | null>(null)
  return (
    <Sheet title="Link a bank" onClose={onCancel}>
      <Field label="Whose bank is it?">
        <Segmented full value={owner} onChange={setOwner} options={[{ value: 'A', label: names.A }, { value: 'B', label: names.B }]} />
      </Field>
      <Field label="Count its spending as">
        <Segmented
          full
          value={split ?? owner}
          onChange={setSplit}
          options={[
            { value: 'A', label: names.A },
            { value: 'B', label: names.B },
            { value: 'ours', label: 'Ours' },
          ]}
        />
      </Field>
      <p className="text-sm text-slate-500 dark:text-slate-400">
        Plaid's window opens next. Pick your bank and log in. Big banks may send you to their own website to approve, then back here. You can change any transaction's category or split afterwards.
      </p>
      <button className={primaryButton} onClick={() => onGo(owner, split ?? owner)}>Continue to Plaid</button>
    </Sheet>
  )
}
