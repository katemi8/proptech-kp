type InlineDeleteConfirmProps = {
  active: boolean
  onConfirm: () => void
  onCancel: () => void
}

export function InlineDeleteConfirm({ active, onConfirm, onCancel }: InlineDeleteConfirmProps) {
  if (!active) return null
  return (
    <span className="inline-flex flex-wrap items-center gap-2 text-sm">
      <span className="text-stone-600">Удалить?</span>
      <button type="button" className="rounded-lg bg-red-600 px-2 py-1 text-white" onClick={onConfirm}>
        Да
      </button>
      <button type="button" className="text-stone-700 underline" onClick={onCancel}>
        Отмена
      </button>
    </span>
  )
}