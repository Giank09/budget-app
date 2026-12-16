// Linked banks (Phase 7). Talks to your own small server (see server/worker.js),
// which talks to Plaid. Transactions are saved on this device only, like everything else.
//
// The flow:
// 1. linkBank(): server makes a "link token" → Plaid's window opens → you log in to your bank
//    → the server swaps the result for a locked bank key → we save it in bankItems.
// 2. syncBank(): sends the locked key to the server, gets new/changed/removed transactions,
//    and adds them to your transactions (skipping transfers and matching ones you typed by hand).
import { db, type BankAccount, type BankItem, type Category, type Kind, type Person, type Transaction } from '../db/db'
import { DEFAULT_BANK_SERVER } from './bankConfig'
import { computeShares, merchantKey } from './transactions'

// ----- This device's connection to the server -----
// Kept in this device's local settings (not in backups), so a backup file alone can't reach your banks.

export function getServer() {
  return {
    url: (localStorage.getItem('bankServerUrl') || DEFAULT_BANK_SERVER).replace(/\/+$/, ''),
    passphrase: localStorage.getItem('bankPassphrase') || '',
  }
}

export function saveServer(url: string, passphrase: string) {
  localStorage.setItem('bankServerUrl', url.trim())
  localStorage.setItem('bankPassphrase', passphrase.trim())
}

export function isServerSet() {
  const s = getServer()
  return !!s.url && !!s.passphrase
}

export class BankError extends Error {
  code?: string
  constructor(message: string, code?: string) {
    super(message)
    this.code = code
  }
}

// Sends one request to your server (used for banks and for syncing the two phones).
export async function call<T>(path: string, body: object = {}): Promise<T> {
  const { url, passphrase } = getServer()
  if (!url) throw new BankError('The server address is not set yet.')
  let res: Response
  try {
    res = await fetch(url + path, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'X-App-Passphrase': passphrase },
      body: JSON.stringify(body),
    })
  } catch {
    throw new BankError("Couldn't reach your server. Check the internet connection and the server address.", 'OFFLINE')
  }
  const json = await res.json().catch(() => ({}))
  if (!res.ok) throw new BankError(json.error || `Server error ${res.status}`, json.code)
  return json as T
}

// Checks the server address and passphrase. Returns "sandbox" or "production".
export async function testServer() {
  const res = await call<{ env: 'sandbox' | 'production' }>('/ping')
  return res.env
}

// ----- Plaid's sign-in window ("Plaid Link") -----
// Plaid requires its script to be loaded from Plaid's own site, so it only loads when needed.

interface LinkMetadata {
  institution?: { name: string; institution_id: string } | null
  accounts?: { id: string; name: string; mask?: string | null; type?: string; subtype?: string | null }[]
}
interface PlaidHandler {
  open: () => void
  destroy: () => void
}
declare global {
  interface Window {
    Plaid?: {
      create: (config: {
        token: string
        receivedRedirectUri?: string
        onSuccess: (publicToken: string, metadata: LinkMetadata) => void
        onExit: (err: { display_message?: string; error_message?: string } | null) => void
      }) => PlaidHandler
    }
  }
}

let scriptPromise: Promise<void> | null = null
function loadPlaidScript() {
  if (window.Plaid) return Promise.resolve()
  scriptPromise ??= new Promise<void>((resolve, reject) => {
    const s = document.createElement('script')
    s.src = 'https://cdn.plaid.com/link/v2/stable/link-initialize.js'
    s.onload = () => resolve()
    s.onerror = () => {
      scriptPromise = null
      reject(new BankError("Couldn't load Plaid. Check the internet connection."))
    }
    document.head.appendChild(s)
  })
  return scriptPromise
}

// Opens Plaid's window. Resolves with the result, or null if you closed it.
async function openLink(token: string, receivedRedirectUri?: string) {
  await loadPlaidScript()
  return new Promise<{ publicToken: string; metadata: LinkMetadata } | null>((resolve, reject) => {
    const handler = window.Plaid!.create({
      token,
      receivedRedirectUri,
      onSuccess: (publicToken, metadata) => {
        handler.destroy()
        resolve({ publicToken, metadata })
      },
      onExit: (err) => {
        handler.destroy()
        if (err) reject(new BankError(err.display_message || err.error_message || 'Plaid closed with an error.'))
        else resolve(null)
      },
    })
    handler.open()
  })
}

// Some banks (Chase, Bank of America...) send you to their own website to log in and then
// back to the app. Before opening Plaid we remember what we were doing, so we can finish after.
interface Pending {
  linkToken: string
  mode: 'new' | 'reconnect'
  owner?: Person
  split?: BankItem['split']
  itemDbId?: number
}
const PENDING_KEY = 'plaidPending'

// Link a new bank. Returns the saved bank, or null if you closed Plaid's window.
export async function linkBank(owner: Person, split: BankItem['split']) {
  const { linkToken } = await call<{ linkToken: string }>('/link-token')
  const pending: Pending = { linkToken, mode: 'new', owner, split }
  localStorage.setItem(PENDING_KEY, JSON.stringify(pending))
  const result = await openLink(linkToken).finally(() => localStorage.removeItem(PENDING_KEY))
  if (!result) return null
  return finishNewLink(result.publicToken, result.metadata, owner, split)
}

async function finishNewLink(publicToken: string, metadata: LinkMetadata, owner: Person, split: BankItem['split']) {
  const res = await call<{ lockedToken: string; itemId: string; env: BankItem['env'] }>('/exchange', { publicToken })
  const accounts: BankAccount[] = (metadata.accounts ?? []).map((a) => ({
    id: a.id,
    name: a.name,
    mask: a.mask ?? undefined,
    type: a.type,
    // Checking, savings and credit cards are counted. Loans and investments are left out at first.
    include: a.type === 'depository' || a.type === 'credit' || !a.type,
  }))
  const id = await db.bankItems.add({
    itemId: res.itemId,
    institution: metadata.institution?.name ?? 'Bank',
    lockedToken: res.lockedToken,
    env: res.env,
    owner,
    split,
    accounts,
    status: 'ok',
    createdAt: Date.now(),
  })
  return (await db.bankItems.get(id))!
}

// Fixes a broken connection (password changed, yearly re-approval). Uses no new slot.
export async function reconnectBank(item: BankItem) {
  const { linkToken } = await call<{ linkToken: string }>('/link-token', { lockedToken: item.lockedToken })
  localStorage.setItem(PENDING_KEY, JSON.stringify({ linkToken, mode: 'reconnect', itemDbId: item.id } satisfies Pending))
  const result = await openLink(linkToken).finally(() => localStorage.removeItem(PENDING_KEY))
  if (!result) return false
  await db.bankItems.update(item.id!, { status: 'ok', statusMessage: undefined })
  return true
}

// Call when the app opens: if we just came back from a bank's website, finish linking.
// Returns the bank that was linked or reconnected, or null if there was nothing to finish.
export async function finishBankRedirect() {
  if (!new URLSearchParams(location.search).has('oauth_state_id')) return null
  const receivedRedirectUri = location.href.split('#')[0]
  // Clean the address bar so a reload doesn't try again.
  history.replaceState(null, '', location.pathname + '#/banks')
  const saved = localStorage.getItem(PENDING_KEY)
  localStorage.removeItem(PENDING_KEY)
  if (!saved) return null
  const pending = JSON.parse(saved) as Pending
  const result = await openLink(pending.linkToken, receivedRedirectUri)
  if (!result) return null
  if (pending.mode === 'new') return finishNewLink(result.publicToken, result.metadata, pending.owner ?? 'A', pending.split ?? 'ours')
  await db.bankItems.update(pending.itemDbId!, { status: 'ok', statusMessage: undefined })
  return (await db.bankItems.get(pending.itemDbId!)) ?? null
}

// Disconnects a bank at Plaid and forgets it here. Transactions already added stay.
export async function removeBank(item: BankItem) {
  try {
    await call('/remove', { lockedToken: item.lockedToken })
  } catch (e) {
    // If the server can't unlock it (or Plaid already removed it), still forget it here.
    if ((e as BankError).code === 'OFFLINE') throw e
  }
  await db.bankItems.delete(item.id!)
}

// ----- Syncing -----

interface BankTxn {
  id: string
  account: string
  amount: number // positive = money out, negative = money in
  date: string
  name: string
  pending: boolean
  category: string | null
  detail: string | null
}
interface SyncPage {
  added: BankTxn[]
  modified: BankTxn[]
  removed: string[]
  nextCursor: string
  hasMore: boolean
  status?: string
  accounts: { id: string; name: string; mask?: string; type?: string }[]
}

export interface SyncResult {
  added: number
  matched: number // already typed by hand, so linked instead of added again
  skipped: number // transfers and card payments
  stillLoading: boolean // the bank's history isn't ready yet at Plaid
}

// Transfers between your own accounts and credit card payments aren't spending,
// and counting them would double-count what the card already shows.
export function isTransfer(t: Pick<BankTxn, 'category' | 'detail'>) {
  return t.category === 'TRANSFER_IN' || t.category === 'TRANSFER_OUT' || t.detail === 'LOAN_PAYMENTS_CREDIT_CARD_PAYMENT'
}

// Plaid's category → the names of your categories to try, in order.
const GUESSES: Record<string, string[]> = {
  FOOD_AND_DRINK_GROCERIES: ['Groceries'],
  FOOD_AND_DRINK: ['Eating Out', 'Restaurants', 'Food'],
  TRANSPORTATION_GAS: ['Gas', 'Fuel'],
  TRANSPORTATION: ['Transport', 'Transportation', 'Gas'],
  RENT_AND_UTILITIES_RENT: ['Rent'],
  RENT_AND_UTILITIES: ['Utilities', 'Bills'],
  ENTERTAINMENT_TV_AND_MOVIES: ['Subscriptions'],
  ENTERTAINMENT_MUSIC_AND_AUDIO: ['Subscriptions'],
  ENTERTAINMENT: ['Fun', 'Entertainment'],
  MEDICAL: ['Health', 'Medical'],
  PERSONAL_CARE: ['Health', 'Personal Care', 'Shopping'],
  GENERAL_MERCHANDISE: ['Shopping'],
  HOME_IMPROVEMENT: ['Home', 'Shopping'],
  TRAVEL: ['Travel', 'Fun'],
  INCOME_WAGES: ['Salary', 'Paycheck', 'Wages'],
}

// Picks a category: your remembered choice for this merchant first, then Plaid's category,
// then "Other". Returns undefined only if you have no categories of that kind at all.
export function guessCategory(
  t: Pick<BankTxn, 'name' | 'category' | 'detail'>,
  kind: Kind,
  categories: Category[],
  rules: Map<string, number>,
) {
  const usable = categories.filter((c) => c.kind === kind && !c.archived).sort((a, b) => a.order - b.order)
  const remembered = rules.get(merchantKey(t.name))
  if (remembered && usable.some((c) => c.id === remembered)) return remembered
  const byName = (name: string) => usable.find((c) => c.name.toLowerCase() === name.toLowerCase())?.id
  for (const key of [t.detail, t.category]) {
    for (const name of (key && GUESSES[key]) || []) {
      const id = byName(name)
      if (id) return id
    }
  }
  return byName(kind === 'income' ? 'Other Income' : 'Other') ?? byName('Other') ?? usable[0]?.id
}

function shiftDate(iso: string, days: number) {
  const [y, m, d] = iso.split('-').map(Number)
  const date = new Date(Date.UTC(y, m - 1, d + days))
  return date.toISOString().slice(0, 10)
}

// Gets everything new for one bank and saves it. Never throws: problems are saved on the bank's status.
export async function syncBank(item: BankItem): Promise<SyncResult | null> {
  const pages: SyncPage[] = []
  try {
    // Plaid hands out changes a page at a time. If data changes while we're paging,
    // Plaid asks us to start over from our last saved bookmark.
    for (let attempt = 0; ; attempt++) {
      pages.length = 0
      let cursor = item.cursor
      try {
        for (;;) {
          const page = await call<SyncPage>('/sync', { lockedToken: item.lockedToken, cursor })
          pages.push(page)
          cursor = page.nextCursor
          if (!page.hasMore) break
        }
        break
      } catch (e) {
        if ((e as BankError).code === 'TRANSACTIONS_SYNC_MUTATION_DURING_PAGINATION' && attempt < 3) continue
        throw e
      }
    }
  } catch (e) {
    const err = e as BankError
    if (err.code === 'OFFLINE') return null // try again next time, nothing is wrong with the bank
    const reconnect = err.code === 'ITEM_LOGIN_REQUIRED' || err.code === 'PENDING_EXPIRATION' || err.code === 'PENDING_DISCONNECT'
    await db.bankItems.update(item.id!, {
      status: reconnect ? 'reconnect' : 'error',
      statusMessage: reconnect ? 'The bank needs you to log in again.' : err.message,
    })
    return null
  }
  return applyPages(item, pages)
}

// Saves the pages from Plaid in one all-or-nothing step.
export async function applyPages(item: BankItem, pages: SyncPage[]): Promise<SyncResult> {
  const result: SyncResult = { added: 0, matched: 0, skipped: 0, stillLoading: false }
  await db.transaction('rw', [db.transactions, db.bankItems, db.categories, db.merchantRules], async () => {
    const fresh = (await db.bankItems.get(item.id!))!
    const categories = await db.categories.toArray()
    const rules = new Map((await db.merchantRules.toArray()).map((r) => [r.key, r.categoryId]))

    // Keep the account list up to date (new accounts are included unless they're loans/investments).
    const accounts = [...fresh.accounts]
    for (const a of pages.at(-1)?.accounts ?? []) {
      if (!accounts.some((x) => x.id === a.id)) {
        accounts.push({ id: a.id, name: a.name, mask: a.mask, type: a.type, include: a.type === 'depository' || a.type === 'credit' })
      }
    }
    const included = new Set(accounts.filter((a) => a.include).map((a) => a.id))

    for (const page of pages) {
      // Removed at the bank (usually a pending charge replaced by the final one).
      for (const bankTxnId of page.removed) {
        const t = await db.transactions.where('bankTxnId').equals(bankTxnId).first()
        if (!t) continue
        if (t.fromBank) await db.transactions.delete(t.id!)
        else await db.transactions.update(t.id!, { bankTxnId: undefined, bankItemId: undefined })
      }

      for (const bt of [...page.added, ...page.modified]) {
        // Pending charges can still change; they're added once the bank finalizes them.
        if (bt.pending || !included.has(bt.account)) continue
        const kind: Kind = bt.amount > 0 ? 'expense' : 'income'
        const amount = Math.round(Math.abs(bt.amount) * 100)
        if (amount === 0) continue

        const existing =
          (await db.transactions.where('bankTxnId').equals(bt.id).first()) ?? (await db.transactions.where('uid').equals(`bank:${bt.id}`).first())
        if (existing) {
          // Changed at the bank. Only update ones the bank created; your own edits win.
          if (existing.fromBank && (existing.amount !== amount || existing.date !== bt.date || existing.kind !== kind)) {
            const split = existing.split === 'custom' ? fresh.split : existing.split
            await db.transactions.update(existing.id!, { amount, date: bt.date, kind, split, ...computeShares(amount, split) })
          }
          continue
        }
        if (isTransfer(bt)) {
          result.skipped++
          continue
        }

        // Already typed by hand? Same type and amount within 3 days, not yet linked to a bank charge.
        const nearby = await db.transactions
          .where('date')
          .between(shiftDate(bt.date, -3), shiftDate(bt.date, 3), true, true)
          .filter((t) => !t.bankTxnId && t.kind === kind && t.amount === amount)
          .toArray()
        if (nearby.length) {
          const dayDiff = (t: Transaction) => Math.abs(Date.parse(t.date) - Date.parse(bt.date))
          const match = nearby.sort((a, b) => dayDiff(a) - dayDiff(b))[0]
          await db.transactions.update(match.id!, { bankTxnId: bt.id, bankItemId: fresh.id, bankMerchant: bt.name })
          result.matched++
          continue
        }

        const categoryId = guessCategory(bt, kind, categories, rules)
        if (categoryId === undefined) continue
        await db.transactions.add({
          uid: `bank:${bt.id}`, // the same on both phones, so a charge synced by both is only added once
          kind,
          amount,
          categoryId,
          date: bt.date,
          note: bt.name,
          paidBy: fresh.owner,
          split: fresh.split,
          ...computeShares(amount, fresh.split),
          bankTxnId: bt.id,
          bankItemId: fresh.id,
          bankMerchant: bt.name,
          fromBank: 1,
          createdAt: Date.now(),
        })
        result.added++
      }
    }

    const last = pages.at(-1)
    result.stillLoading = last?.status === 'NOT_READY'
    await db.bankItems.update(fresh.id!, {
      accounts,
      cursor: last?.nextCursor ?? fresh.cursor,
      lastSyncAt: Date.now(),
      status: 'ok',
      statusMessage: result.stillLoading ? 'Your bank is still sending its history. Check back in a few minutes.' : undefined,
    })
  })
  return result
}

// Syncs every bank that hasn't synced in the last few hours. Runs when the app opens.
let running: Promise<void> | null = null
export function syncAllBanks({ force = false } = {}) {
  if (!isServerSet() || !navigator.onLine) return Promise.resolve()
  running ??= (async () => {
    try {
      const items = await db.bankItems.toArray()
      const FOUR_HOURS = 4 * 60 * 60 * 1000
      for (const item of items) {
        if (item.status === 'reconnect') continue
        if (!force && item.lastSyncAt && Date.now() - item.lastSyncAt < FOUR_HOURS) continue
        await syncBank(item)
      }
    } finally {
      running = null
    }
  })()
  return running
}
