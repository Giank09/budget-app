// Turns dark mode on or off by adding/removing the "dark" class on the page.
import type { Settings } from '../db/db'

export function applyTheme(theme: Settings['theme']) {
  const systemDark = window.matchMedia('(prefers-color-scheme: dark)').matches
  const dark = theme === 'dark' || (theme === 'system' && systemDark)
  document.documentElement.classList.toggle('dark', dark)
}
