import { Check, ChevronDown, Plus } from 'lucide-react'
import { useEffect, useId, useLayoutEffect, useRef, useState } from 'react'
import { createPortal } from 'react-dom'

export type UkWorkspaceOption = {
  settlement_id: string
  settlement_name: string
}

type UkWorkspaceSwitcherProps = {
  settlements: UkWorkspaceOption[]
  selectedId: string | null
  onSelect: (settlementId: string) => void
  onAddCommunity: () => void
  disabled?: boolean
}

export function UkWorkspaceSwitcher({
  settlements,
  selectedId,
  onSelect,
  onAddCommunity,
  disabled,
}: UkWorkspaceSwitcherProps) {
  const [open, setOpen] = useState(false)
  const rootRef = useRef<HTMLDivElement>(null)
  const buttonRef = useRef<HTMLButtonElement>(null)
  const listboxId = useId()
  const selected = settlements.find((row) => row.settlement_id === selectedId) ?? null
  const label = selected?.settlement_name ?? 'Выберите сообщество'
  const [menuRect, setMenuRect] = useState<{ top: number; left: number; width: number } | null>(null)

  function updateMenuRect() {
    const el = buttonRef.current
    if (!el) return
    const rect = el.getBoundingClientRect()
    setMenuRect({
      top: rect.bottom + 4,
      left: rect.left,
      width: Math.max(rect.width, 240),
    })
  }

  useLayoutEffect(() => {
    if (!open) return
    updateMenuRect()
    const onReflow = () => updateMenuRect()
    window.addEventListener('resize', onReflow)
    window.addEventListener('scroll', onReflow, true)
    return () => {
      window.removeEventListener('resize', onReflow)
      window.removeEventListener('scroll', onReflow, true)
    }
  }, [open])

  useEffect(() => {
    if (!open) return
    function onPointerDown(event: MouseEvent) {
      const target = event.target as Node
      if (rootRef.current?.contains(target)) return
      const menu = document.getElementById(listboxId)
      if (menu?.contains(target)) return
      setOpen(false)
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
  }, [open, listboxId])

  const menu =
    open && menuRect
      ? createPortal(
          <div
            id={listboxId}
            role="listbox"
            aria-label="Сообщества"
            style={{
              position: 'fixed',
              top: menuRect.top,
              left: menuRect.left,
              width: menuRect.width,
              zIndex: 60,
            }}
            className="min-w-[240px] max-h-[min(70vh,20rem)] overflow-auto rounded-2xl border border-stone-200 bg-white p-1.5 shadow-lg"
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
                  className="flex w-full items-center gap-2 rounded-xl px-3 py-2.5 text-left text-sm hover:bg-pine-50"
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
              className="flex w-full items-center gap-2 rounded-xl px-3 py-2.5 text-left text-sm text-stone-700 hover:bg-stone-50"
            >
              <Plus className="h-4 w-4 shrink-0" aria-hidden />
              Добавить сообщество
            </button>
          </div>,
          document.body,
        )
      : null

  return (
    <div ref={rootRef} className="relative inline-flex min-w-0 max-w-[220px] sm:max-w-[280px]">
      <button
        ref={buttonRef}
        type="button"
        disabled={disabled}
        onClick={() => {
          setOpen((value) => {
            const next = !value
            if (next) updateMenuRect()
            return next
          })
        }}
        aria-expanded={open}
        aria-haspopup="listbox"
        aria-controls={listboxId}
        className="inline-flex max-w-full items-center gap-2 truncate rounded-xl bg-stone-100/90 px-3 py-1.5 text-sm font-medium text-stone-900 hover:bg-stone-200/80 disabled:opacity-60"
      >
        <span className="min-w-0 truncate">{label}</span>
        <ChevronDown
          className={`h-4 w-4 shrink-0 text-stone-500 transition-transform ${open ? 'rotate-180' : ''}`}
          aria-hidden
        />
      </button>
      {menu}
    </div>
  )
}