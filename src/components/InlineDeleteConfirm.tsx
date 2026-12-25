type InlineDeleteConfirmProps = {
  active: boolean
  onConfirm: () => void
  onCancel: () => void
  message?: string
  confirmLabel?: string
  busy?: boolean
  layout?: 'inline' | 'stacked'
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