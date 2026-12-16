// Lets any screen open the quick-add sheet, either empty (new) or with a
// transaction already filled in (edit). React calls this sharing a "context".
import { createContext, useContext } from 'react'
import type { Transaction } from '../db/db'

export const QuickAddContext = createContext<(tx?: Transaction) => void>(() => {})

// Usage in a screen: const openQuickAdd = useQuickAdd(); openQuickAdd(someTransaction)
export function useQuickAdd() {
  return useContext(QuickAddContext)
}
