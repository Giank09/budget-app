// The bank-link server for Our Budget.
//
// It runs for free on Cloudflare Workers and sits between the app and Plaid.
// It exists only because Plaid's secret keys must never be inside the app itself.
//
// It also keeps your two phones in sync (see "Syncing two phones" below). For that it stores
// each phone's changes in a small free Cloudflare database (D1), LOCKED with your passphrase
// by the app before they leave the phone, so the database only ever holds scrambled text.
//
// Bank links: it stores NOTHING. Each bank's Plaid "access token" is locked (encrypted)
// with TOKEN_KEY and handed back to the app, which keeps the locked copy on the device.
// The app sends it back with each request; the server unlocks it, talks to Plaid,
// and forgets it again.
//
// Settings it needs (Cloudflare dashboard > your Worker > Settings > Variables and Secrets):
//   PLAID_CLIENT_ID   (secret)  from dashboard.plaid.com > Developers > Keys
//   PLAID_SECRET      (secret)  the Sandbox secret while testing, the Production secret later
//   PLAID_ENV         (text)    "sandbox" while testing, "production" for real banks
//   APP_PASSPHRASE    (secret)  a long passphrase; the app must send the same one
//   TOKEN_KEY         (secret)  a long random string used to lock bank tokens. Never change it,
//                               or every linked bank has to be linked again.
//   ALLOWED_ORIGINS   (text, optional) web addresses allowed to call this server, comma separated.
//                               Default: https://giank09.github.io,http://localhost:5173
//   REDIRECT_URI      (text, optional) the app's address, registered in Plaid's dashboard,
//                               used by banks that send you to their own website to log in.
//
// And one "binding" (Cloudflare dashboard > your Worker > Settings > Bindings) for syncing:
//   DB                (D1 database) any empty D1 database. The server creates its own table.

const DEFAULT_ORIGINS = 'https://giank09.github.io,http://localhost:5173'

export default {
  async fetch(request, env) {
    const cors = corsHeaders(request, env)
    if (request.method === 'OPTIONS') return new Response(null, { status: 204, headers: cors })
    const reply = (body, status = 200) =>
      new Response(JSON.stringify(body), { status, headers: { ...cors, 'Content-Type': 'application/json' } })

    if (request.method !== 'POST') return reply({ error: 'Use POST.' }, 405)
    if (!env.APP_PASSPHRASE) return reply({ error: 'The server is missing this setting: APP_PASSPHRASE' }, 500)
    if (!(await samePassphrase(request.headers.get('X-App-Passphrase') ?? '', env.APP_PASSPHRASE))) {
      return reply({ error: 'Wrong passphrase.', code: 'BAD_PASSPHRASE' }, 401)
    }

    let body = {}
    try {
      body = await request.json()
    } catch {
      // an empty body is fine for /ping
    }

    try {
      const path = new URL(request.url).pathname

      // ----- Syncing two phones -----
      if (path.startsWith('/sync/')) return reply(await handleSync(env, path, body))

      // Everything below is for bank links and needs the Plaid settings.
      const missing = ['PLAID_CLIENT_ID', 'PLAID_SECRET', 'TOKEN_KEY'].filter((k) => !env[k])
      if (missing.length && path !== '/ping') {
        return reply({ error: `The server is missing these settings: ${missing.join(', ')}` }, 500)
      }
      const plaidEnv = env.PLAID_ENV === 'production' ? 'production' : 'sandbox'
      const plaid = (endpoint, data) => callPlaid(env, plaidEnv, endpoint, data)

      // Checks the passphrase and tells the app which mode the server is in.
      if (path === '/ping') return reply({ ok: true, env: plaidEnv, sync: !!env.DB })

      // Step 1 of linking (or reconnecting) a bank: a short-lived token that opens Plaid's window.
      if (path === '/link-token') {
        const data = {
          client_name: 'Our Budget',
          user: { client_user_id: 'our-budget-user' },
          country_codes: ['US', 'CA'],
          language: 'en',
        }
        if (env.REDIRECT_URI) data.redirect_uri = env.REDIRECT_URI
        if (body.lockedToken) {
          // Reconnect ("update mode"): fixes a broken connection without using a new slot.
          const item = await unlock(env, body.lockedToken)
          data.access_token = item.t
        } else {
          data.products = ['transactions']
          data.transactions = { days_requested: 730 }
        }
        const res = await plaid('/link/token/create', data)
        return reply({ linkToken: res.link_token })
      }

      // Step 2 of linking: swap the one-time token from Plaid's window for the long-lived one, then lock it.
      if (path === '/exchange') {
        if (!body.publicToken) return reply({ error: 'publicToken is missing.' }, 400)
        const res = await plaid('/item/public_token/exchange', { public_token: body.publicToken })
        const lockedToken = await lock(env, { t: res.access_token, i: res.item_id, e: plaidEnv })
        return reply({ lockedToken, itemId: res.item_id, env: plaidEnv })
      }

      // New, changed and removed transactions since the last sync. One page (up to 500) per call;
      // the app keeps calling while hasMore is true. Small pages keep this inside the free plan.
      if (path === '/sync') {
        const item = await unlock(env, body.lockedToken)
        const data = { access_token: item.t, count: 500, options: { include_original_description: false } }
        if (body.cursor) data.cursor = body.cursor
        const res = await plaid('/transactions/sync', data)
        return reply({
          added: res.added.map(slim),
          modified: res.modified.map(slim),
          removed: res.removed.map((r) => r.transaction_id),
          nextCursor: res.next_cursor,
          hasMore: res.has_more,
          status: res.transactions_update_status,
          accounts: (res.accounts ?? []).map((a) => ({ id: a.account_id, name: a.name, mask: a.mask, type: a.type, subtype: a.subtype })),
        })
      }

      // Disconnects a bank at Plaid. (On the free Trial plan this does NOT give the slot back.)
      if (path === '/remove') {
        const item = await unlock(env, body.lockedToken)
        await plaid('/item/remove', { access_token: item.t })
        return reply({ ok: true })
      }

      return reply({ error: 'Unknown address.' }, 404)
    } catch (err) {
      if (err.code === 'NO_DB') return reply({ error: err.message, code: err.code }, 501)
      if (err instanceof PlaidError) return reply({ error: err.message, code: err.code }, 502)
      return reply({ error: err.message || 'Something went wrong on the server.', code: err.code }, 400)
    }
  },
}

// ----- Syncing two phones -----
// The server is a simple mailbox. Each phone posts its changes as locked (encrypted) packets,
// and asks for every packet newer than the last one it saw. The server can't read the packets;
// the phones unlock them with the passphrase and work out who changed what.

let tableReady = false
async function syncDb(env) {
  if (!env.DB) {
    throw Object.assign(new Error('Syncing is not set up on the server yet: add a D1 database binding named DB (see SETUP.md).'), { code: 'NO_DB' })
  }
  if (!tableReady) {
    await env.DB.prepare(
      'CREATE TABLE IF NOT EXISTS sync_log (seq INTEGER PRIMARY KEY AUTOINCREMENT, device TEXT NOT NULL, blob TEXT NOT NULL, created INTEGER NOT NULL)',
    ).run()
    tableReady = true
  }
  return env.DB
}

const MAX_PACKET = 1_500_000 // characters; the app sends much smaller packets
const MAX_REPLY = 2_000_000 // characters per reply; the app asks again for the rest

async function handleSync(env, path, body) {
  const DB = await syncDb(env)

  // Packets newer than "after". Replies in pages; "more" says there are more to fetch.
  if (path === '/sync/pull') {
    const after = Number(body.after) || 0
    const { results } = await DB.prepare('SELECT seq, device, blob FROM sync_log WHERE seq > ? ORDER BY seq LIMIT 50').bind(after).all()
    const rows = []
    let size = 0
    for (const r of results) {
      if (rows.length && size + r.blob.length > MAX_REPLY) break
      rows.push(r)
      size += r.blob.length
    }
    // MIN/MAX on the row number are instant (COUNT would read every row, which counts against the free limit).
    const stats = await DB.prepare('SELECT MIN(seq) AS first, MAX(seq) AS head FROM sync_log').first()
    const count = stats.head ? stats.head - stats.first + 1 : 0
    return { rows, more: rows.length < results.length || results.length === 50, count, head: stats.head ?? 0 }
  }

  // One packet of changes from a phone.
  if (path === '/sync/push') {
    if (typeof body.blob !== 'string' || !body.blob || body.blob.length > MAX_PACKET) throw new Error('The sync packet is missing or too big.')
    const device = String(body.device || '').slice(0, 64)
    const res = await DB.prepare('INSERT INTO sync_log (device, blob, created) VALUES (?, ?, ?)').bind(device, body.blob, Date.now()).run()
    return { seq: res.meta.last_row_id }
  }

  // Tidy-up: once a phone has posted a full copy of everything, older packets aren't needed.
  if (path === '/sync/compact') {
    const upTo = Number(body.upTo) || 0
    await DB.prepare('DELETE FROM sync_log WHERE seq <= ?').bind(upTo).run()
    return { ok: true }
  }

  throw new Error('Unknown address.')
}

// Only the fields the app uses, so responses stay small.
function slim(t) {
  return {
    id: t.transaction_id,
    account: t.account_id,
    amount: t.amount, // Plaid: positive = money out, negative = money in
    currency: t.iso_currency_code,
    date: t.date,
    name: t.merchant_name || t.name,
    pending: t.pending,
    category: t.personal_finance_category?.primary ?? null,
    detail: t.personal_finance_category?.detailed ?? null,
  }
}

class PlaidError extends Error {
  constructor(message, code) {
    super(message)
    this.code = code
  }
}

async function callPlaid(env, plaidEnv, endpoint, data) {
  const base = env.PLAID_BASE_URL || `https://${plaidEnv}.plaid.com`
  const res = await fetch(base + endpoint, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ client_id: env.PLAID_CLIENT_ID, secret: env.PLAID_SECRET, ...data }),
  })
  const json = await res.json().catch(() => ({}))
  if (!res.ok) throw new PlaidError(json.display_message || json.error_message || `Plaid error ${res.status}`, json.error_code)
  return json
}

function corsHeaders(request, env) {
  const allowed = (env.ALLOWED_ORIGINS || DEFAULT_ORIGINS).split(',').map((s) => s.trim())
  const origin = request.headers.get('Origin') ?? ''
  return {
    'Access-Control-Allow-Origin': allowed.includes(origin) ? origin : allowed[0],
    'Access-Control-Allow-Methods': 'POST, OPTIONS',
    'Access-Control-Allow-Headers': 'Content-Type, X-App-Passphrase',
    'Access-Control-Max-Age': '86400',
    Vary: 'Origin',
  }
}

// Compares passphrases without leaking how many characters matched.
async function samePassphrase(given, expected) {
  const enc = new TextEncoder()
  const [a, b] = await Promise.all([
    crypto.subtle.digest('SHA-256', enc.encode(given)),
    crypto.subtle.digest('SHA-256', enc.encode(expected)),
  ])
  const x = new Uint8Array(a)
  const y = new Uint8Array(b)
  let diff = 0
  for (let i = 0; i < x.length; i++) diff |= x[i] ^ y[i]
  return diff === 0
}

// ----- Locking and unlocking bank tokens (AES-GCM encryption) -----

async function lockKey(env) {
  const raw = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(env.TOKEN_KEY))
  return crypto.subtle.importKey('raw', raw, 'AES-GCM', false, ['encrypt', 'decrypt'])
}

async function lock(env, value) {
  const iv = crypto.getRandomValues(new Uint8Array(12))
  const data = new TextEncoder().encode(JSON.stringify(value))
  const sealed = new Uint8Array(await crypto.subtle.encrypt({ name: 'AES-GCM', iv }, await lockKey(env), data))
  const out = new Uint8Array(iv.length + sealed.length)
  out.set(iv)
  out.set(sealed, iv.length)
  return btoa(String.fromCharCode(...out))
}

async function unlock(env, locked) {
  if (!locked) throw Object.assign(new Error('lockedToken is missing.'), { code: 'BAD_TOKEN' })
  try {
    const bytes = Uint8Array.from(atob(locked), (c) => c.charCodeAt(0))
    const plain = await crypto.subtle.decrypt({ name: 'AES-GCM', iv: bytes.slice(0, 12) }, await lockKey(env), bytes.slice(12))
    return JSON.parse(new TextDecoder().decode(plain))
  } catch {
    throw Object.assign(new Error("This bank link can't be unlocked by this server. Was TOKEN_KEY changed?"), { code: 'BAD_TOKEN' })
  }
}
