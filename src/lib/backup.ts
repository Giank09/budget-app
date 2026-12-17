// Backup & restore. Since nothing is stored in the cloud, these files are your safety net.
// - exportBackup(): saves everything into one .json file
// - importBackup(): replaces everything on this device with a backup file
// - exportCSV(): transactions as a spreadsheet file (opens in Excel / Numbers / Google Sheets)
import { db } from '../db/db'
import { todayISO } from './dates'

const TABLES = ['settings', 'categories', 'transactions', 'recurring', 'goals', 'settlements', 'bankItems', 'merchantRules', 'groceryLists', 'groceryItems', 'incomes', 'debts', 'ignoredCharges'] as const

// Gives a file to the user. On iPhone/iPad this opens the Share sheet ("Save to Files",
// AirDrop, Mail...). On computers it downloads the file.
async function deliverFile(name: string, text: string, type: string) {
  const file = new File([text], name, { type })
  const touch = window.matchMedia('(pointer: coarse)').matches
  if (touch && navigator.canShare?.({ files: [file] })) {
    try {
      await navigator.share({ files: [file] })
      return true
    } catch (e) {
      if ((e as Error).name === 'AbortError') return false // user closed the Share sheet
      // anything else: fall back to a normal download below
    }
  }
  const url = URL.createObjectURL(file)
  const a = document.createElement('a')
  a.href = url
  a.download = name
  document.body.appendChild(a)
  a.click()
  a.remove()
  setTimeout(() => URL.revokeObjectURL(url), 10_000)
  return true
}

export async function exportBackup() {
  const data: Record<string, unknown[]> = {}
  for (const t of TABLES) data[t] = await db.table(t).toArray()
  const backup = { app: 'our-budget', version: 1, exportedAt: new Date().toISOString(), data }
  const ok = await deliverFile(`budget-backup-${todayISO()}.json`, JSON.stringify(backup, null, 2), 'application/json')
  // Remember when, for the 30-day reminder.
  if (ok) await db.settings.update('app', { lastBackupAt: Date.now() })
  return ok
}

// Reads a backup file and checks it looks right before changing anything.
export async function readBackupFile(file: File) {
  let parsed: { app?: string; data?: Record<string, unknown[]>; exportedAt?: string }
  try {
    parsed = JSON.parse(await file.text())
  } catch {
    throw new Error("This file isn't a valid backup (it couldn't be read as JSON).")
  }
  if (parsed.app !== 'our-budget' || !parsed.data || !Array.isArray(parsed.data.settings) || parsed.data.settings.length === 0) {
    throw new Error("This file isn't a backup from this app.")
  }
  const count = (parsed.data.transactions ?? []).length
  return { backup: parsed as { data: Record<string, unknown[]>; exportedAt?: string }, count }
}

// Wipes this device's data and loads the backup. All-or-nothing: if anything
// fails halfway, the database stays exactly as it was.
export async function restoreBackup(backup: { data: Record<string, unknown[]> }) {
  await db.transaction('rw', TABLES.map((t) => db.table(t)), async () => {
    for (const t of TABLES) {
      await db.table(t).clear()
      const rows = backup.data[t] ?? []
      if (rows.length) await db.table(t).bulkAdd(rows)
    }
  })
}

// One row per transaction. Amounts are written as plain numbers (12.50) so spreadsheets can add them up.
export async function exportCSV() {
  const [settings, categories, transactions] = await Promise.all([
    db.settings.get('app'),
    db.categories.toArray(),
    db.transactions.orderBy('date').toArray(),
  ])
  const names = { A: settings?.personA ?? 'A', B: settings?.personB ?? 'B' }
  const catName = new Map(categories.map((c) => [c.id, c.name]))
  const whose = { A: names.A, B: names.B, ours: 'Ours', custom: 'Custom' }
  // Wrap text in quotes and double any quotes inside it, so commas in notes don't break columns.
  const cell = (v: string | number) => `"${String(v).replace(/"/g, '""')}"`
  const money = (c: number) => (c / 100).toFixed(2)
  const header = ['Date', 'Type', 'Category', 'Note', 'Amount', 'Paid by', 'Whose', `${names.A} share`, `${names.B} share`, 'Recurring']
  const rows = transactions.map((t) => [
    t.date,
    t.kind === 'expense' ? 'Expense' : 'Income',
    catName.get(t.categoryId) ?? '',
    t.note,
    money(t.amount),
    names[t.paidBy],
    whose[t.split],
    money(t.shareA),
    money(t.shareB),
    t.recurringId ? 'Yes' : '',
  ])
  const csv = [header, ...rows].map((r) => r.map(cell).join(',')).join('\r\n')
  // The invisible BOM character (\uFEFF) at the start helps Excel show accents and symbols correctly.
  return deliverFile(`budget-transactions-${todayISO()}.csv`, '\uFEFF' + csv, 'text/csv')
}

// True if the last backup (or app setup, if never backed up) was 30+ days ago.
export function backupIsDue(lastBackupAt: number | undefined, createdAt: number) {
  const DAY = 24 * 60 * 60 * 1000
  return Date.now() - (lastBackupAt ?? createdAt) > 30 * DAY
}
