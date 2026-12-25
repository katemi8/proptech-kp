/** Loader for slow mobile networks — full screen or inset in a cabinet page. */
export function PageLoader({
  label = 'Загрузка…',
  compact = false,
}: {
  label?: string
  compact?: boolean
}) {
  const spinner = (
    <div
      className={`animate-spin rounded-full border-[3px] border-pine-200 border-t-pine-700 ${
        compact ? 'h-8 w-8' : 'h-10 w-10'
      }`}
      aria-hidden
    />
  )

  if (compact) {
    return (
      <div className="flex flex-col items-center gap-3 py-16 text-pine-800" role="status" aria-live="polite" aria-busy="true">
        {spinner}
        <p className="text-center text-base font-medium">{label}</p>
      </div>
    )
  }

  return (
    <main
      className="flex min-h-svh flex-col items-center justify-center gap-4 bg-sand-50 px-6 text-pine-800"
      role="status"
      aria-live="polite"
      aria-busy="true"
    >
      {spinner}
      <p className="text-center text-base font-medium">{label}</p>
    </main>
  )
}