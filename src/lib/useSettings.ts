// A "hook" that gives any screen the current settings and updates it automatically
// whenever the settings change in the database.
import { useLiveQuery } from 'dexie-react-hooks'
import { db } from '../db/db'

// Returns: undefined while loading, null if setup hasn't been done, or the settings.
export function useSettings() {
  return useLiveQuery(async () => (await db.settings.get('app')) ?? null)
}
