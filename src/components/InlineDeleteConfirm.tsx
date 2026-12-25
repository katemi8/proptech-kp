type InlineDeleteConfirmProps = {
  active: boolean
  onConfirm: () => void
  onCancel: () => void
  message?: string
  confirmLabel?: string
  busy?: boolean
  layout?: 'inline' | 'stacked' | 'strip'
}

export function InlineDeleteConfirm({
  active,
  onConfirm,
  onCancel,
  message = 'Удалить?',
  confirmLabel = 'Да',
  busy = false,
  layout = 'inline',
}: InlineDeleteConfirmProps) {
  if (!active) return null
  if (layout === 'strip') {
    return (
      <div className="mt-3 border-t border-stone-200/80 pt-3">
        <div className="grid grid-cols-2 gap-2.5 md:flex md:justify-end md:gap-2.5">
          <button
            type="button"
            className="rounded-xl bg-stone-100 px-4 py-2 text-sm font-medium text-stone-700 hover:bg-stone-200 disabled:opacity-60"
            onClick={onCancel}
            disabled={busy}
          >
            Отмена
          </button>
          <button
            type="button"
            disabled={busy}
            className="rounded-xl bg-red-600 px-4 py-2 text-sm font-medium text-white hover:bg-red-700 disabled:opacity-60"
            onClick={onConfirm}
          >
            {confirmLabel === 'Да' ? 'Удалить' : confirmLabel}
          </button>
        </div>
      </div>
    )
  }
  if (layout === 'stacked') {
    return (
      <div className="w-full min-w-0 space-y-3 text-sm">
        <p className="text-stone-700">{message}</p>
        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            disabled={busy}
            className="min-h-11 rounded-xl bg-red-600 px-4 py-2 font-medium text-white disabled:opacity-60"
            onClick={onConfirm}
          >
            {confirmLabel}
          </button>
          <button
            type="button"
            className="min-h-11 px-2 text-stone-700 underline"
            onClick={onCancel}
            disabled={busy}
          >
            Отмена
          </button>
        </div>
      </div>
    )
  }
  return (
    <span className="inline-flex flex-wrap items-center gap-2 text-sm">
      <span className="text-stone-600">{message}</span>
      <button
        type="button"
        disabled={busy}
        className="rounded-lg bg-red-600 px-2 py-1 text-white disabled:opacity-60"
        onClick={onConfirm}
      >
        {confirmLabel}
      </button>
      <button type="button" className="text-stone-700 underline" onClick={onCancel} disabled={busy}>
        Отмена
      </button>
    </span>
  )
}