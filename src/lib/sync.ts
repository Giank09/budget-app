// Syncing your two phones.
//
// How it works, in plain words:
// - Every change you make is stamped with when it happened (see src/db/syncMiddleware.ts).
// - Every so often the app sends the changes it hasn't sent yet to your server, LOCKED with the
//   passphrase, and fetches the changes the other phone sent. The server only ever sees scrambled text.
// - If both phones changed the same thing, the newest change wins. Different things never clash:
//   if you add a coffee and she adds groceries while both offline, both are kept.
// - The first time a phone turns sync on, its data is MERGED with what's already shared:
//   nothing on the phone is deleted. Categories with the same name become one.
import { useSyncExternalStore } from 'react'
import { db, type Person, type Settings, type Split, type Synced } from '../db/db'
import { SYNCED_TABLES, markRemote, randomUid, setLocalChangeListener, type SyncedTable } from '../db/syncMiddleware'
import { BankError, call, getServer } from './bank'

// ----- This phone's sync state (kept in this phone's local settings, not in backups) -----

const KEY = { on: 'syncOn', device: 'syncDevice', seq: 'syncSeq', at: 'syncLastAt', error: 'syncError' }

export interface SyncStatus {
  on: boolean
  busy: boolean
  lastAt: number | null
  error: string
}

function readStatus(): SyncStatus {
  return {
    on: localStorage.getItem(KEY.on) === '1',
    busy,
    lastAt: Number(localStorage.getItem(KEY.at)) || null,
    error: localStorage.getItem(KEY.error) || '',
  }
}
let busy = false
let status = readStatus()
const listeners = new Set<() => void>()
function changed() {
  status = readStatus()
  listeners.forEach((l) => l())
}
function setError(message: string) {
  if (message) localStorage.setItem(KEY.error, message)
  else localStorage.removeItem(KEY.error)
}

export function useSyncStatus() {
  return useSyncExternalStore(
    (l) => {
      listeners.add(l)
      return () => listeners.delete(l)
    },
    () => status,
  )
}

function deviceId() {
  let id = localStorage.getItem(KEY.device)
  if (!id) {
    id = randomUid()
    localStorage.setItem(KEY.device, id)
  }
  return id
}

export function isSyncOn() {
  return localStorage.getItem(KEY.on) === '1'
}

// ----- Locking and unlocking (AES-GCM, with a key made from the passphrase) -----

let keyCache: { passphrase: string; key: CryptoKey } | null = null
async function lockKey() {
  const { passphrase } = getServer()
  if (!passphrase) throw new BankError('Enter the passphrase first.')
  if (keyCache?.passphrase === passphrase) return keyCache.key
  const enc = new TextEncoder()
  const base = await crypto.subtle.importKey('raw', enc.encode(passphrase), 'PBKDF2', false, ['deriveKey'])
  const key = await crypto.subtle.deriveKey(
    { name: 'PBKDF2', salt: enc.encode('our-budget-sync-v1'), iterations: 210_000, hash: 'SHA-256' },
    base,
    { name: 'AES-GCM', length: 256 },
    false,
    ['encrypt', 'decrypt'],
  )
  keyCache = { passphrase, key }
  return key
}

function toBase64(bytes: Uint8Array) {
  let s = ''
  for (let i = 0; i < bytes.length; i += 0x8000) s += String.fromCharCode(...bytes.subarray(i, i + 0x8000))
  return btoa(s)
}

async function lock(value: unknown) {
  const iv = crypto.getRandomValues(new Uint8Array(12))
  const data = new TextEncoder().encode(JSON.stringify(value))
  const sealed = new Uint8Array(await crypto.subtle.encrypt({ name: 'AES-GCM', iv }, await lockKey(), data))
  const out = new Uint8Array(iv.length + sealed.length)
  out.set(iv)
  out.set(sealed, iv.length)
  return toBase64(out)
}

async function unlock<T>(blob: string): Promise<T> {
  try {
    const bytes = Uint8Array.from(atob(blob), (c) => c.charCodeAt(0))
    const plain = await crypto.subtle.decrypt({ name: 'AES-GCM', iv: bytes.slice(0, 12) }, await lockKey(), bytes.slice(12))
    return JSON.parse(new TextDecoder().decode(plain))
  } catch {
    throw new BankError("Couldn't unlock the shared data. Both phones must use exactly the same passphrase.", 'BAD_SYNC_KEY')
  }
}

// ----- What's sent between phones -----

// One change: a record's latest version (v), or a deletion (d).
interface Change {
  t: SyncedTable
  u: string // uid
  at: number // updatedAt
  d?: 1
  v?: Record<string, unknown>
}
interface Packet {
  dev: string
  changes: Change[]
}

// Links between records use local id numbers, which differ between phones,
// so they're sent as the linked record's uid instead.
const LINKS: Partial<Record<SyncedTable, Record<string, SyncedTable>>> = {
  transactions: { categoryId: 'categories', recurringId: 'recurring', bankItemId: 'bankItems' },
  recurring: { categoryId: 'categories' },
  merchantRules: { categoryId: 'categories' },
  groceryLists: { transactionId: 'transactions' },
  groceryItems: { listId: 'groceryLists' },
  incomes: { categoryId: 'categories' },
}
// Fields that belong to this phone only.
const LOCAL_ONLY = new Set(['id', 'uid', 'updatedAt', 'dirty'])
const SETTINGS_SHARED = ['personA', 'personB', 'currency', 'debtExtra', 'debtStrategy'] as const

type Row = Synced & { id?: number | string } & Record<string, unknown>

// Loads every shared table once, with quick lookups by uid and by id.
async function loadAll() {
  const byUid = {} as Record<SyncedTable, Map<string, Row>>
  const byId = {} as Record<SyncedTable, Map<unknown, Row>>
  for (const t of SYNCED_TABLES) {
    const rows = (await db.table(t).toArray()) as Row[]
    byUid[t] = new Map(rows.filter((r) => r.uid).map((r) => [r.uid!, r]))
    byId[t] = new Map(rows.map((r) => [r.id, r]))
  }
  return { byUid, byId }
}

function toWire(t: SyncedTable, row: Row, byId: Record<SyncedTable, Map<unknown, Row>>): Change {
  const v: Record<string, unknown> = {}
  if (t === 'settings') {
    for (const k of SETTINGS_SHARED) v[k] = row[k]
  } else {
    for (const [k, val] of Object.entries(row)) if (!LOCAL_ONLY.has(k) && val !== undefined) v[k] = val
    for (const [field, target] of Object.entries(LINKS[t] ?? {})) {
      if (row[field] == null) continue
      delete v[field]
      const uid = byId[target].get(row[field])?.uid
      if (uid) v[field + 'Uid'] = uid
    }
  }
  return { t, u: row.uid!, at: row.updatedAt ?? 1, v }
}

// ----- Pull: fetch and apply the other phone's changes -----

interface PullPage {
  rows: { seq: number; device: string; blob: string }[]
  more: boolean
  count: number
  head: number
}

async function pull(joining: boolean) {
  const me = deviceId()
  let seq = Number(localStorage.getItem(KEY.seq)) || 0
  const changes: Change[] = []
  let page: PullPage
  do {
    page = await call<PullPage>('/sync/pull', { after: seq })
    for (const row of page.rows) {
      if (row.device !== me) changes.push(...(await unlock<Packet>(row.blob)).changes)
      seq = row.seq
    }
  } while (page.more && page.rows.length)

  if (changes.length) {
    if (joining) await matchPeople(changes)
    await apply(changes, joining)
  }
  localStorage.setItem(KEY.seq, String(seq))
  return { count: page.count, head: Math.max(seq, page.head) }
}

// If the other phone entered the names the other way round ("A" is you on one phone and
// your partner on the other), swap them on this phone first, so "paid by" stays correct.
async function matchPeople(changes: Change[]) {
  const remote = changes.filter((c) => c.t === 'settings' && c.v).at(-1)?.v as Partial<Settings> | undefined
  const local = await db.settings.get('app')
  if (!remote || !local) return
  const n = (s?: string) => (s ?? '').trim().toLowerCase()
  if (n(local.personA) === n(local.personB)) return
  if (n(local.personA) !== n(remote.personB) || n(local.personB) !== n(remote.personA)) return
  const other = <T extends string>(p: T) => (p === 'A' ? 'B' : p === 'B' ? 'A' : p) as T
  await db.transaction('rw', [db.transactions, db.recurring, db.settlements, db.bankItems, db.incomes, db.debts, db.settings], async () => {
    const swapMoney = (r: { paidBy: Person; split: Split; shareA: number; shareB: number }) => {
      const a = r.shareA
      r.paidBy = other(r.paidBy)
      r.split = other(r.split)
      r.shareA = r.shareB
      r.shareB = a
    }
    await db.transactions.toCollection().modify(swapMoney)
    await db.recurring.toCollection().modify(swapMoney)
    await db.settlements.toCollection().modify((s) => {
      s.from = other(s.from)
      s.to = other(s.to)
    })
    await db.bankItems.toCollection().modify((b) => {
      b.owner = other(b.owner)
      b.split = other(b.split)
    })
    await db.incomes.toCollection().modify((i) => {
      i.person = other(i.person)
    })
    await db.debts.toCollection().modify((d) => {
      d.owner = other(d.owner)
    })
    await db.settings.update('app', { personA: local.personB, personB: local.personA })
  })
}

async function apply(incoming: Change[], joining: boolean) {
  // Only the newest version of each record matters.
  const latest = new Map<string, Change>()
  for (const c of incoming) {
    const key = `${c.t}:${c.u}`
    const prev = latest.get(key)
    if (!prev || c.at >= prev.at) latest.set(key, c)
  }

  await db.transaction('rw', [...SYNCED_TABLES.map((t) => db.table(t)), db.tombstones], async (tx) => {
    markRemote(tx)
    const { byUid } = await loadAll()
    const tombstones = new Map((await db.tombstones.toArray()).map((t) => [t.key, t]))

    // Categories before the transactions that use them, and so on.
    for (const t of SYNCED_TABLES) {
      const table = db.table(t)
      for (const c of latest.values()) {
        if (c.t !== t) continue
        const local = byUid[t].get(c.u)
        const tomb = tombstones.get(`${t}:${c.u}`)
        // When a phone first joins, what's already shared wins. After that, the newest change wins.
        if (!joining) {
          if (local?.dirty && (local.updatedAt ?? 0) > c.at) continue // changed here more recently
          if (!local && tomb && tomb.at >= c.at) continue // deleted here more recently
        }
        if (c.d) {
          if (local) {
            await table.delete(local.id!)
            byUid[t].delete(c.u)
          }
          continue
        }
        if (tomb) await db.tombstones.delete(tomb.key)

        const v = { ...c.v } as Record<string, unknown>
        for (const [field, target] of Object.entries(LINKS[t] ?? {})) {
          const linkUid = v[field + 'Uid'] as string | undefined
          delete v[field + 'Uid']
          const linkedId = linkUid ? byUid[target].get(linkUid)?.id : undefined
          if (linkedId !== undefined) v[field] = linkedId
          else if (field === 'categoryId') v[field] = fallbackCategory(byUid.categories, (t === 'incomes' ? 'income' : v.kind) as string, local?.categoryId)
        }
        let row: Row
        if (t === 'settings') {
          row = { theme: 'system', createdAt: Date.now(), ...local, ...v, id: 'app' }
        } else {
          row = { ...v }
          if (local) row.id = local.id
        }
        Object.assign(row, { uid: c.u, updatedAt: c.at, dirty: 0 })
        const id = await table.put(row)
        row.id = id as number
        byUid[t].set(c.u, row)
      }
    }
  })
}

// A transaction whose category was deleted on the other phone goes to "Other".
function fallbackCategory(categories: Map<string, Row>, kind: string, current: unknown) {
  const list = [...categories.values()]
  if (current !== undefined && list.some((c) => c.id === current)) return current
  const ofKind = list.filter((c) => c.kind === (kind || 'expense'))
  const other = ofKind.find((c) => /^other/i.test(String(c.name)))
  return (other ?? ofKind[0] ?? list[0])?.id ?? 0
}

// If both phones synced the same bank charge at once, keep one copy (both phones pick the same one).
async function removeDuplicateBankCharges() {
  const all = await db.transactions.where('bankTxnId').above('').toArray()
  const groups = new Map<string, typeof all>()
  for (const t of all) groups.set(t.bankTxnId!, [...(groups.get(t.bankTxnId!) ?? []), t])
  const extra: number[] = []
  for (const group of groups.values()) {
    if (group.length < 2) continue
    // Prefer the one you typed by hand (matched), then the smallest uid.
    group.sort((a, b) => Number(!!a.fromBank) - Number(!!b.fromBank) || String(a.uid).localeCompare(String(b.uid)))
    extra.push(...group.slice(1).map((t) => t.id!))
  }
  if (extra.length) await db.transactions.bulkDelete(extra)
}

// ----- Push: send this phone's changes -----

const PER_PACKET = 200

async function sendPackets(changes: Change[]) {
  for (let i = 0; i < changes.length; i += PER_PACKET) {
    const blob = await lock({ dev: deviceId(), changes: changes.slice(i, i + PER_PACKET) } satisfies Packet)
    await call('/sync/push', { device: deviceId(), blob })
  }
}

async function push() {
  const { byId } = await loadAll()
  const dirty: { t: SyncedTable; row: Row }[] = []
  for (const t of SYNCED_TABLES) for (const row of byId[t].values()) if (row.dirty === 1 && row.uid) dirty.push({ t, row })
  const tombs = await db.tombstones.where('pushed').equals(0).toArray()
  if (!dirty.length && !tombs.length) return

  const changes: Change[] = [
    ...dirty.map(({ t, row }) => toWire(t, row, byId)),
    ...tombs.map((d) => ({ t: d.table as SyncedTable, u: d.uid, at: d.at, d: 1 as const })),
  ]
  await sendPackets(changes)

  // Mark as sent, unless it changed again while we were sending.
  await db.transaction('rw', [...SYNCED_TABLES.map((t) => db.table(t)), db.tombstones], async (tx) => {
    markRemote(tx)
    for (const { t, row } of dirty) {
      const now = (await db.table(t).get(row.id!)) as Row | undefined
      if (now && now.updatedAt === row.updatedAt) await db.table(t).update(row.id!, { dirty: 0 })
    }
    for (const d of tombs) {
      const now = await db.tombstones.get(d.key)
      if (now && now.at === d.at) await db.tombstones.update(d.key, { pushed: 1 })
    }
  })
}

// When the server has piled up lots of small packets, replace them with one full copy,
// so a phone joining later doesn't have to download years of history.
async function compact(upTo: number) {
  const { byId } = await loadAll()
  const changes: Change[] = []
  for (const t of SYNCED_TABLES) for (const row of byId[t].values()) if (row.uid) changes.push(toWire(t, row, byId))
  for (const d of await db.tombstones.toArray()) changes.push({ t: d.table as SyncedTable, u: d.uid, at: d.at, d: 1 })
  await sendPackets(changes)
  await call('/sync/compact', { upTo })
}

// ----- Running a sync -----

let running: Promise<void> | null = null
let again = false

// Fetches the other phone's changes, then sends this phone's. Safe to call often.
export function syncNow(): Promise<void> {
  if (!isSyncOn() || !navigator.onLine) return Promise.resolve()
  if (running) {
    again = true // something changed during this sync: go once more after it
    return running
  }
  running = (async () => {
    busy = true
    changed()
    try {
      do {
        again = false
        const joining = !localStorage.getItem(KEY.seq)
        const { count, head } = await pull(joining)
        await removeDuplicateBankCharges()
        await push()
        if (count > 1500) await compact(head)
      } while (again)
      localStorage.setItem(KEY.at, String(Date.now()))
      setError('')
    } catch (e) {
      const err = e as BankError
      // No internet: not worth an error message, it will catch up later.
      if (err.message === 'Unknown address.') setError('Your server needs its update for syncing (the new worker.js, see server/SETUP.md).')
      else if (err.code !== 'OFFLINE') setError(err.message)
    } finally {
      busy = false
      running = null
      changed()
    }
  })()
  return running
}

// Turn sync on. The first sync merges this phone's data with what's already shared.
export async function turnSyncOn() {
  localStorage.setItem(KEY.on, '1')
  localStorage.removeItem(KEY.seq)
  setError('')
  changed()
  await syncNow()
  return readStatus()
}

export function turnSyncOff() {
  localStorage.removeItem(KEY.on)
  localStorage.removeItem(KEY.seq)
  setError('')
  changed()
}

// Keeps syncing in the background while the app is open:
// a couple of seconds after any change, when you come back to the app, and every 20 seconds while it's open.
let started = false
export function startAutoSync() {
  if (started) return
  started = true
  let timer: ReturnType<typeof setTimeout> | undefined
  setLocalChangeListener(() => {
    if (!isSyncOn()) return
    clearTimeout(timer)
    timer = setTimeout(syncNow, 2000)
  })
  const visible = () => document.visibilityState === 'visible'
  setInterval(() => visible() && syncNow(), 20_000)
  window.addEventListener('online', () => syncNow())
}
