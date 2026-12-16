// Simple line icons drawn with SVG, so we don't need an icon library.
type P = { className?: string }
const base = 'fill-none stroke-current'
const props = { strokeWidth: 2, strokeLinecap: 'round' as const, strokeLinejoin: 'round' as const, viewBox: '0 0 24 24' }

export const HomeIcon = ({ className = 'h-6 w-6' }: P) => (
  <svg {...props} className={`${base} ${className}`}><path d="M3 10.5 12 3l9 7.5V20a1 1 0 0 1-1 1h-5v-6H9v6H4a1 1 0 0 1-1-1z" /></svg>
)
export const BudgetIcon = ({ className = 'h-6 w-6' }: P) => (
  <svg {...props} className={`${base} ${className}`}><path d="M21 12a9 9 0 1 1-9-9v9z" /><path d="M15 3.5A9 9 0 0 1 20.5 9H15z" /></svg>
)
export const ListIcon = ({ className = 'h-6 w-6' }: P) => (
  <svg {...props} className={`${base} ${className}`}><path d="M8 6h13M8 12h13M8 18h13M3 6h.01M3 12h.01M3 18h.01" /></svg>
)
export const GoalIcon = ({ className = 'h-6 w-6' }: P) => (
  <svg {...props} className={`${base} ${className}`}><circle cx="12" cy="12" r="9" /><circle cx="12" cy="12" r="5" /><circle cx="12" cy="12" r="1" /></svg>
)
export const PlusIcon = ({ className = 'h-6 w-6' }: P) => (
  <svg {...props} className={`${base} ${className}`}><path d="M12 5v14M5 12h14" /></svg>
)
export const GearIcon = ({ className = 'h-6 w-6' }: P) => (
  <svg {...props} className={`${base} ${className}`}><circle cx="12" cy="12" r="3" /><path d="M19.4 15a1.7 1.7 0 0 0 .3 1.8l.1.1a2 2 0 1 1-2.8 2.8l-.1-.1a1.7 1.7 0 0 0-1.8-.3 1.7 1.7 0 0 0-1 1.5V21a2 2 0 1 1-4 0v-.1a1.7 1.7 0 0 0-1.1-1.5 1.7 1.7 0 0 0-1.8.3l-.1.1a2 2 0 1 1-2.8-2.8l.1-.1a1.7 1.7 0 0 0 .3-1.8 1.7 1.7 0 0 0-1.5-1H3a2 2 0 1 1 0-4h.1a1.7 1.7 0 0 0 1.5-1.1 1.7 1.7 0 0 0-.3-1.8l-.1-.1a2 2 0 1 1 2.8-2.8l.1.1a1.7 1.7 0 0 0 1.8.3H9a1.7 1.7 0 0 0 1-1.5V3a2 2 0 1 1 4 0v.1a1.7 1.7 0 0 0 1 1.5 1.7 1.7 0 0 0 1.8-.3l.1-.1a2 2 0 1 1 2.8 2.8l-.1.1a1.7 1.7 0 0 0-.3 1.8V9a1.7 1.7 0 0 0 1.5 1H21a2 2 0 1 1 0 4h-.1a1.7 1.7 0 0 0-1.5 1z" /></svg>
)
export const BackIcon = ({ className = 'h-6 w-6' }: P) => (
  <svg {...props} className={`${base} ${className}`}><path d="M15 18l-6-6 6-6" /></svg>
)
