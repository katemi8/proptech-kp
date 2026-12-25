type InlineDeleteConfirmProps = {
  active: boolean
  onConfirm: () => void
  onCancel: () => void
  message?: string
  confirmLabel?: string
  busy?: boolean
}

export function InlineDeleteConfirm({
  active,
  onConfirm,
  onCancel,
  message = 'Удалить?',
  confirmLabel = 'Да',
  busy = false,
}: InlineDeleteConfirmProps) {
  if (!active) return null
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