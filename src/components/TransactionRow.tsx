// One transaction in a list.
// - Phone/iPad: swipe left to show Edit and Delete. Tap to edit.
// - Computer with a mouse: Edit and Delete buttons appear on the right.
import { useRef, useState } from 'react'
import type { Category, Settings, Transaction } from '../db/db'
import { friendlyDate } from '../lib/dates'
import { formatMoney } from '../lib/money'
import { deleteTransaction } from '../lib/transactions'

const REVEAL = 144 // how far (in pixels) the row slides to show the buttons

export default function TransactionRow({ tx, category, settings, onEdit, showDate, compact }: {
  tx: Transaction
  category?: Category
  settings: Settings
  onEdit: () => void
  showDate?: boolean // show the date in the small grey line (for lists not grouped by day)
  compact?: boolean // no Edit/Delete buttons for mouse users (click the row to edit)
}) {
  const [offset, setOffset] = useState(0) // how far the row is slid left right now
  const [dragging, setDragging] = useState(false)
  const start = useRef<{ x: number; base: number; moved: boolean } | null>(null)

  const names = { A: settings.personA, B: settings.personB }
  const whose = tx.split === 'ours' ? 'Ours' : tx.split === 'custom' ? 'Split' : `${names[tx.split]}'s`
  const sign = tx.kind === 'income' ? '+' : '−'

  async function remove() {
    if (tx.id && confirm('Delete this transaction?')) await deleteTransaction(tx.id)
    setOffset(0)
  }

  // ----- Swipe handling (touch only) -----
  function onPointerDown(e: React.PointerEvent) {
    if (e.pointerType === 'mouse') return
    start.current = { x: e.clientX, base: offset, moved: false }
  }
  function onPointerMove(e: React.PointerEvent) {
    if (!start.current) return
    const dx = e.clientX - start.current.x
    if (Math.abs(dx) > 6) {
      start.current.moved = true
      setDragging(true)
    }
    setOffset(Math.min(0, Math.max(-REVEAL, start.current.base + dx)))
  }
  function onPointerUp() {
    if (!start.current) return
    const moved = start.current.moved
    start.current = null
    setDragging(false)
    if (!moved) {
      // A simple tap: close if open, otherwise edit.
      if (offset !== 0) setOffset(0)
      else onEdit()
      return
    }
    setOffset((o) => (o < -REVEAL / 2 ? -REVEAL : 0)) // snap open or closed
  }

  return (
    <div className="group relative overflow-hidden">
      {/* The buttons hidden underneath (revealed by swiping) */}
      <div className="absolute inset-y-0 right-0 flex pointer-fine:hidden" style={{ width: REVEAL }}>
        <button onClick={() => { setOffset(0); onEdit() }} className="flex-1 bg-slate-400 font-semibold text-white dark:bg-slate-600">Edit</button>
        <button onClick={remove} className="flex-1 bg-red-500 font-semibold text-white">Delete</button>
      </div>

      {/* The visible row, which slides */}
      <div
        className={`relative flex touch-pan-y items-center gap-3 bg-white px-5 py-3 select-none pointer-fine:cursor-pointer dark:bg-slate-900 ${dragging ? '' : 'transition-transform'}`}
        style={{ transform: `translateX(${offset}px)` }}
        onPointerDown={onPointerDown}
        onPointerMove={onPointerMove}
        onPointerUp={onPointerUp}
        onPointerCancel={() => { start.current = null; setDragging(false); setOffset(0) }}
        onClick={(e) => { if ((e.nativeEvent as PointerEvent).pointerType === 'mouse') onEdit() }}
      >
        <span className="grid h-10 w-10 shrink-0 place-items-center rounded-2xl text-xl" style={{ background: (category?.color ?? '#64748b') + '22' }}>
          {category?.icon ?? '❓'}
        </span>
        <div className="min-w-0 flex-1">
          <div className="truncate font-medium">{tx.note || category?.name || 'Unknown'}</div>
          <div className="truncate text-xs text-slate-500 dark:text-slate-400">
            {showDate ? `${friendlyDate(tx.date)} · ` : ''}
            {tx.note ? `${category?.name} · ` : ''}
            {names[tx.paidBy]} {tx.kind === 'income' ? 'received' : 'paid'} · {whose}
            {tx.bankTxnId ? ' · 🏦' : ''}
          </div>
        </div>
        <span className={`shrink-0 font-semibold tabular-nums ${tx.kind === 'income' ? 'text-emerald-600 dark:text-emerald-400' : ''}`}>
          {sign}{formatMoney(tx.amount, settings.currency)}
        </span>

        {/* Mouse users on wider windows get Edit/Delete buttons. Clicking the row also edits. */}
        <div className={`hidden gap-1 ${compact ? '' : 'sm:pointer-fine:flex'}`}>
          <button
            onClick={(e) => { e.stopPropagation(); onEdit() }}
            className="rounded-lg px-2 py-1 text-xs font-medium text-slate-500 opacity-60 group-hover:opacity-100 hover:bg-slate-100 dark:hover:bg-slate-800"
          >
            Edit
          </button>
          <button
            onClick={(e) => { e.stopPropagation(); remove() }}
            className="rounded-lg px-2 py-1 text-xs font-medium text-red-600 opacity-60 group-hover:opacity-100 hover:bg-red-50 dark:hover:bg-red-950"
          >
            Delete
          </button>
        </div>
      </div>
    </div>
  )
}
