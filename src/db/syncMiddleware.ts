// Behind-the-scenes helper for syncing two phones (see src/lib/sync.ts).
//
// Every time the app saves something, this stamps it with:
//   uid       a name for the record that is the same on both phones
//   updatedAt when it changed (if both phones change the same thing, the newest wins)
//   dirty     1 = "not sent to the other phone yet"
// and every time something is deleted, it writes a "tombstone" so the other phone deletes it too.
// Doing it here means none of the screens need to know about syncing.
import type { DBCore, DBCoreMutateRequest, DBCoreTable, DBCoreTransaction, Middleware, Transaction } from 'dexie'

// The tables that are shared between the two phones.
export const SYNCED_TABLES = ['settings', 'categories', 'recurring', 'bankItems', 'merchantRules', 'goals', 'settlements', 'transactions', 'groceryLists', 'groceryItems', 'incomes', 'debts', 'ignoredCharges'] as const
export type SyncedTable = (typeof SYNCED_TABLES)[number]
const SYNCED = new Set<string>(SYNCED_TABLES)

// Changes that came FROM the other phone are saved inside transactions marked here,
// so they aren't stamped as new local changes (which would bounce them straight back).
const remoteTransactions = new WeakSet<object>()
export function markRemote(tx: Transaction) {
  remoteTransactions.add((tx as unknown as { idbtrans: object }).idbtrans)
}

// Called after every change made on this phone, so sync can send it soon.
let onLocalChange: () => void = () => {}
export function setLocalChangeListener(listener: () => void) {
  onLocalChange = listener
}

export function randomUid() {
  if (crypto.randomUUID) return crypto.randomUUID()
  const b = crypto.getRandomValues(new Uint8Array(16))
  return Array.from(b, (x) => x.toString(16).padStart(2, '0')).join('')
}

const slug = (s: unknown) => String(s ?? '').toLowerCase().replace(/\s+/g, ' ').trim()

// Records that have a natural name get a uid made from it. That way "Groceries" on
// your phone and "Groceries" on your partner's phone are recognised as the same category.
// eslint-disable-next-line @typescript-eslint/no-explicit-any
export function naturalUid(table: string, v: any): string | undefined {
  switch (table) {
    case 'settings':
      return 'settings'
    case 'categories':
      return `cat:${v.kind}:${slug(v.name)}`
    case 'recurring':
      return `bill:${v.kind}:${slug(v.name)}`
    case 'merchantRules':
      return `rule:${v.key}`
    case 'bankItems':
      return `item:${v.itemId}`
    case 'ignoredCharges':
      return `ignored:${v.key}`
    case 'incomes':
      return `income:${v.person}:${slug(v.name)}`
  }
  return undefined
}

async function uidTakenByOther(table: DBCoreTable, trans: DBCoreTransaction, uid: string, ownKey: unknown) {
  const index = table.schema.getIndexByKeyPath('uid')
  if (!index) return false
  const res = await table.query({
    trans,
    values: false,
    limit: 2,
    // 1 = "equal to"
    query: { index, range: { type: 1, lower: uid, upper: uid, lowerOpen: false, upperOpen: false } as never },
  })
  return res.result.some((k) => k !== ownKey)
}

export const syncMiddleware: Middleware<DBCore> = {
  stack: 'dbcore',
  name: 'sync-stamps',
  create(down) {
    return {
      ...down,
      // Any write to a shared table can also write tombstones, so include that table.
      transaction(stores, mode, options) {
        if (mode === 'readwrite' && stores.some((s) => SYNCED.has(s)) && !stores.includes('tombstones')) {
          stores = [...stores, 'tombstones']
        }
        return down.transaction(stores, mode, options)
      },
      table(name) {
        const table = down.table(name)
        if (!SYNCED.has(name)) return table
        return {
          ...table,
          async mutate(req: DBCoreMutateRequest) {
            const trans = req.trans
            if (remoteTransactions.has(trans) || (trans as unknown as IDBTransaction).mode === 'versionchange') {
              return table.mutate(req)
            }
            const tombstones = down.table('tombstones')
            const now = Date.now()

            if (req.type === 'add' || req.type === 'put') {
              const seen = new Set<string>()
              const pk = table.schema.primaryKey.keyPath as string
              const values = []
              for (const original of req.values) {
                const v = { ...original }
                if (!v.uid) {
                  const natural = naturalUid(name, v)
                  const free = natural && !seen.has(natural) && !(await uidTakenByOther(table, trans, natural, v[pk]))
                  v.uid = free ? natural : randomUid()
                }
                seen.add(v.uid)
                v.updatedAt = now
                v.dirty = 1
                values.push(v)
              }
              // Re-added something that was deleted (e.g. restoring a backup): forget the deletion.
              await tombstones.mutate({ type: 'delete', trans, keys: values.map((v) => `${name}:${v.uid}`) })
              const res = await table.mutate({ ...req, values } as DBCoreMutateRequest)
              onLocalChange()
              return res
            }

            // Deleting: remember what was deleted so the other phone deletes it too.
            let rows: { uid?: string }[] = []
            if (req.type === 'delete') {
              rows = await table.getMany({ trans, keys: req.keys })
            } else if (req.type === 'deleteRange') {
              rows = (await table.query({ trans, values: true, query: { index: table.schema.primaryKey, range: req.range } })).result
            }
            const dead = rows
              .filter((r) => r?.uid)
              .map((r) => ({ key: `${name}:${r.uid}`, table: name, uid: r.uid!, at: now, pushed: 0 as const }))
            if (dead.length) await tombstones.mutate({ type: 'put', trans, values: dead })
            const res = await table.mutate(req)
            onLocalChange()
            return res
          },
        }
      },
    }
  },
}

// Runs once, when the app updates to the version with sync. Gives every existing record a uid.
// updatedAt is set to 1 ("very old"), so nothing here outranks a real change.
export async function upgradeToSync(tx: Transaction) {
  const billUid = new Map<number, string>()
  for (const name of SYNCED_TABLES) {
    const used = new Set<string>()
    const pick = (natural: string | undefined) => {
      const uid = natural && !used.has(natural) ? natural : randomUid()
      used.add(uid)
      return uid
    }
    await tx
      .table(name)
      .toCollection()
      // eslint-disable-next-line @typescript-eslint/no-explicit-any
      .modify((v: any) => {
        let natural = naturalUid(name, v)
        if (name === 'transactions') {
          // Bank charges and monthly bills get a uid both phones would choose, so they never double up.
          if (v.fromBank && v.bankTxnId) natural = `bank:${v.bankTxnId}`
          else if (v.recurringId && billUid.has(v.recurringId)) natural = `rec:${billUid.get(v.recurringId)}:${String(v.date).slice(0, 7)}`
        }
        v.uid = pick(natural)
        v.updatedAt = 1
        v.dirty = 1
        if (name === 'recurring') billUid.set(v.id, v.uid)
      })
  }
}
