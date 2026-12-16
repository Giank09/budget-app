// Helpers for showing money and parsing what the user types.

export const CURRENCIES = [
  { code: 'USD', label: 'US Dollar ($)' },
  { code: 'EUR', label: 'Euro (€)' },
  { code: 'GBP', label: 'British Pound (£)' },
  { code: 'CAD', label: 'Canadian Dollar ($)' },
  { code: 'AUD', label: 'Australian Dollar ($)' },
  { code: 'MXN', label: 'Mexican Peso ($)' },
  { code: 'PHP', label: 'Philippine Peso (₱)' },
  { code: 'INR', label: 'Indian Rupee (₹)' },
  { code: 'JPY', label: 'Japanese Yen (¥)' },
  { code: 'BRL', label: 'Brazilian Real (R$)' },
  { code: 'CHF', label: 'Swiss Franc' },
  { code: 'SEK', label: 'Swedish Krona' },
]

// 1250 cents + "USD" -> "$12.50"
export function formatMoney(cents: number, currency: string) {
  return new Intl.NumberFormat(undefined, { style: 'currency', currency }).format(cents / 100)
}

// "12.5" -> 1250 cents. Returns 0 if it isn't a number.
export function toCents(text: string) {
  const n = Number(text.replace(',', '.'))
  return Number.isFinite(n) ? Math.round(n * 100) : 0
}

// "USD" -> "$", "EUR" -> "€"
export function currencySymbol(currency: string) {
  const parts = new Intl.NumberFormat(undefined, { style: 'currency', currency }).formatToParts(0)
  return parts.find((p) => p.type === 'currency')?.value ?? currency
}
