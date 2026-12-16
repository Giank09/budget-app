// A bottom sheet that slides up. In Phase 2 this becomes the real quick-add form.
export default function QuickAddPlaceholder({ onClose }: { onClose: () => void }) {
  return (
    <div className="fixed inset-0 z-50 flex items-end justify-center bg-black/40 lg:items-center" onClick={onClose}>
      <div
        className="pb-safe w-full max-w-lg rounded-t-3xl bg-white p-6 lg:rounded-3xl dark:bg-slate-900"
        onClick={(e) => e.stopPropagation()} // clicks inside the sheet shouldn't close it
      >
        <div className="mx-auto mb-4 h-1.5 w-10 rounded-full bg-slate-300 lg:hidden dark:bg-slate-700" />
        <h2 className="mb-2 text-xl font-bold">Quick add</h2>
        <p className="mb-6 text-slate-500 dark:text-slate-400">
          The number pad and category picker arrive in Phase 2.
        </p>
        <button onClick={onClose} className="w-full rounded-2xl bg-slate-100 py-3 font-semibold dark:bg-slate-800">
          Close
        </button>
      </div>
    </div>
  )
}
