// Forms for savings goals: create/edit a goal, and add or take out money.
import { useState } from 'react'
import { db, type Goal } from '../db/db'
import { todayISO, toISO } from '../lib/dates'
import { formatMoney, toCents } from '../lib/money'
import { useSettings } from '../lib/useSettings'
import { Field, inputClass, primaryButton, Sheet } from './ui'

const ICONS = ['🎯', '✈️', '🏖️', '🏠', '💍', '🚗', '🛟', '🎓', '🐶', '👶', '💻', '🎁']

// Default target date: one year from today.
function inAYear() {
  const d = new Date()
  d.setFullYear(d.getFullYear() + 1)
  return toISO(d)
}

export function GoalSheet({ goal, onClose }: { goal?: Goal; onClose: () => void }) {
  const [name, setName] = useState(goal?.name ?? '')
  const [icon, setIcon] = useState(goal?.icon ?? '🎯')
  const [targetText, setTargetText] = useState(goal ? String(goal.target / 100) : '')
  const [savedText, setSavedText] = useState(goal ? String(goal.saved / 100) : '')
  const [targetDate, setTargetDate] = useState(goal?.targetDate ?? inAYear())
  const canSave = name.trim() && toCents(targetText) > 0 && targetDate

  async function save() {
    if (!canSave) return
    const data = { name: name.trim(), icon, target: toCents(targetText), saved: toCents(savedText), targetDate }
    if (goal?.id) await db.goals.update(goal.id, data)
    else await db.goals.add({ ...data, createdAt: Date.now() })
    onClose()
  }

  async function remove() {
    if (goal?.id && confirm(`Delete the goal "${goal.name}"?`)) {
      await db.goals.delete(goal.id)
      onClose()
    }
  }

  return (
    <Sheet title={goal ? 'Edit goal' : 'New savings goal'} onClose={onClose}>
      <div className="flex flex-wrap gap-1">
        {ICONS.map((i) => (
          <button key={i} onClick={() => setIcon(i)} className={`rounded-xl px-2 py-1 text-2xl ${icon === i ? 'bg-indigo-100 dark:bg-indigo-950' : ''}`}>{i}</button>
        ))}
      </div>
      <Field label="Goal name">
        <input className={inputClass} value={name} onChange={(e) => setName(e.target.value)} placeholder="e.g. Japan trip" />
      </Field>
      <div className="grid grid-cols-2 gap-3">
        <Field label="Target amount">
          <input className={inputClass} inputMode="decimal" value={targetText} onChange={(e) => setTargetText(e.target.value)} placeholder="0.00" />
        </Field>
        <Field label="Saved so far">
          <input className={inputClass} inputMode="decimal" value={savedText} onChange={(e) => setSavedText(e.target.value)} placeholder="0.00" />
        </Field>
      </div>
      <Field label="Target date">
        <input type="date" className={inputClass} value={targetDate} min={todayISO()} onChange={(e) => setTargetDate(e.target.value)} />
      </Field>
      <div className="flex gap-2 pb-2">
        {goal && <button onClick={remove} className="rounded-2xl bg-red-50 px-5 font-semibold text-red-600 dark:bg-red-950 dark:text-red-400">Delete</button>}
        <button className={primaryButton} disabled={!canSave} onClick={save}>Save</button>
      </div>
    </Sheet>
  )
}

// Quick form to put money into a goal (or take some out).
export function GoalMoneySheet({ goal, onClose }: { goal: Goal; onClose: () => void }) {
  const settings = useSettings()
  const [text, setText] = useState('')
  const amount = toCents(text)

  async function change(sign: 1 | -1) {
    if (amount <= 0 || !goal.id) return
    await db.goals.update(goal.id, { saved: Math.max(0, goal.saved + sign * amount) })
    onClose()
  }

  return (
    <Sheet title={`${goal.icon} ${goal.name}`} onClose={onClose}>
      <p className="text-sm text-slate-500 dark:text-slate-400">
        Saved so far: <b>{formatMoney(goal.saved, settings?.currency ?? 'USD')}</b>
      </p>
      <input className={`${inputClass} text-center text-3xl font-bold`} inputMode="decimal" autoFocus value={text} onChange={(e) => setText(e.target.value)} placeholder="0.00" />
      <div className="flex gap-2 pb-2">
        <button disabled={amount <= 0} onClick={() => change(-1)} className="rounded-2xl bg-slate-100 px-5 font-semibold disabled:opacity-40 dark:bg-slate-800">Take out</button>
        <button className={primaryButton} disabled={amount <= 0} onClick={() => change(1)}>Add money</button>
      </div>
    </Sheet>
  )
}
