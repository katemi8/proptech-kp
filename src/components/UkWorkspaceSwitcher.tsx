import { Check, Plus, Settings2 } from 'lucide-react'
import { useEffect, useId, useRef, useState } from 'react'

export type UkWorkspaceOption = {
  settlement_id: string
  settlement_name: string
}

type UkWorkspaceSwitcherProps = {
  settlements: UkWorkspaceOption[]
  selectedId: string | null
  onSelect: (settlementId: string) => void
  onAddCommunity: () => void
  onManageCommunities: () => void
  disabled?: boolean
}

export function UkWorkspaceSwitcher({
  settlements,
  selectedId,
  onSelect,
  onAddCommunity,
  onManageCommunities,
  disabled,
}: UkWorkspaceSwitcherProps) {
  const [open, setOpen] = useState(false)
  const rootRef = useRef<HTMLDivElement>(null)
  const listboxId = useId()
  const selected = settlements.find((row) => row.settlement_id === selectedId) ?? null
  const label = selected?.settlement_name ?? 'Выберите сообщество'

  useEffect(() => {
    if (!open) return
    function onPointerDown(event: MouseEvent) {
      if (!rootRef.current?.contains(event.target as Node)) setOpen(false)
    }
    function onKeyDown(event: KeyboardEvent) {
      if (event.key === 'Escape') setOpen(false)
    }
    document.addEventListener('mousedown', onPointerDown)
    document.addEventListener('keydown', onKeyDown)
    return () => {
      document.removeEventListener('mousedown', onPointerDown)
      document.removeEventListener('keydown', onKeyDown)
    }
  }, [open])

  return (
    <div ref={rootRef} className="relative min-w-0 w-full md:max-w-[16rem]">
      <button
        type="button"
        disabled={disabled}
        onClick={() => setOpen((value) => !value)}
        aria-expanded={open}
        aria-haspopup="listbox"
        aria-controls={listboxId}
        className="flex w-full min-h-[42px] items-center justify-between gap-2 rounded-xl border border-stone-300 bg-white px-3 py-2.5 text-left text-sm font-medium text-pine-900 disabled:opacity-60"
      >
        <span className="truncate">{label}</span>
        <span className="shrink-0 text-base leading-none text-stone-500" aria-hidden>
          ⌄
        </span>
      </button>

      {open && (
    <div
      id={listboxId}
      role="listbox"
      aria-label="Сообщества"
      className="absolute left-0 right-0 z-40 mt-1 max-h-[min(70vh,20rem)] overflow-auto rounded-2xl border border-stone-200 bg-white py-1 shadow-lg sm:right-auto sm:min-w-[18rem]"
    >
      {settlements.length === 0 && (
        <p className="px-3 py-2 text-sm text-stone-500">Пока нет сообществ</p>
      )}
      {settlements.map((row) => {
        const active = row.settlement_id === selectedId
        return (
          <button
            key={row.settlement_id}
            type="button"
            role="option"
            aria-selected={active}
            onClick={() => {
              onSelect(row.settlement_id)
              setOpen(false)
            }}
            className="flex w-full items-center gap-2 px-3 py-2.5 text-left text-sm hover:bg-pine-50"
          >
            <Check
              className={`h-4 w-4 shrink-0 ${active ? 'text-pine-700' : 'text-transparent'}`}
              aria-hidden
            />
            <span className="min-w-0 truncate font-medium text-pine-900">{row.settlement_name}</span>
          </button>
        )
      })}
      <div className="my-1 border-t border-stone-100" />
      <button
        type="button"
        onClick={() => {
          setOpen(false)
          onAddCommunity()
        }}
        className="flex w-full items-center gap-2 px-3 py-2.5 text-left text-sm font-medium text-pine-800 hover:bg-pine-50"
      >
        <Plus className="h-4 w-4 shrink-0" aria-hidden />
        Добавить сообщество
      </button>
      <button
        type="button"
        onClick={() => {
          setOpen(false)
          onManageCommunities()
        }}
        className="flex w-full items-center gap-2 px-3 py-2.5 text-left text-sm text-stone-700 hover:bg-stone-50"
      >
        <Settings2 className="h-4 w-4 shrink-0" aria-hidden />
        Управление сообществами
      </button>
    </div>
      )}
    </div>
  )
}