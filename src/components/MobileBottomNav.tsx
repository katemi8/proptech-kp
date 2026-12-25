import type { LucideIcon } from 'lucide-react'
import type { ReactNode } from 'react'

export type MobileBottomNavItem = {
  id: string
  label: string
  icon: LucideIcon
  badge?: boolean
}

export function MobileBottomNav({
  items,
  activeId,
  onSelect,
  footer,
  className = '',
}: {
  items: MobileBottomNavItem[]
  activeId: string
  onSelect: (id: string) => void
  footer?: ReactNode
  className?: string
}) {
  return (
    <nav
      className={`fixed bottom-0 left-0 right-0 z-20 w-full max-w-[100%] border-t border-pine-100 bg-white/95 backdrop-blur-sm pb-[max(0.25rem,env(safe-area-inset-bottom))] ${className}`.trim()}
      aria-label="Разделы"
    >
      <div
        className="mx-auto grid w-full max-w-lg min-w-0 px-0.5"
        style={{ gridTemplateColumns: `repeat(${items.length}, minmax(0, 1fr))` }}
      >
        {items.map(({ id, label, icon: Icon, badge }) => {
          const active = activeId === id
          return (
            <button
              key={id}
              type="button"
              onClick={() => onSelect(id)}
              aria-current={active ? 'page' : undefined}
              className={`relative mx-0.5 flex min-h-[3.25rem] min-w-0 flex-col items-center justify-center gap-0.5 rounded-xl px-0.5 py-1.5 transition-colors ${
                active
                  ? 'bg-pine-100 font-semibold text-pine-800 shadow-sm ring-1 ring-pine-200/80'
                  : 'text-stone-500 hover:bg-stone-50'
              }`}
            >
              <span className="relative inline-flex shrink-0">
                <Icon
                  className={`h-5 w-5 ${active ? 'text-pine-700' : 'text-stone-500'}`}
                  aria-hidden
                />
                {badge && !active && (
                  <span
                    className="absolute -right-1 -top-1 h-2.5 w-2.5 rounded-full bg-amber-500 ring-2 ring-white"
                    aria-hidden
                  />
                )}
              </span>
              <span
                className={`block w-full max-w-full truncate text-center text-[9px] leading-tight sm:text-[10px] ${
                  active ? 'text-pine-900' : ''
                }`}
              >
                {label}
              </span>
            </button>
          )
        })}
      </div>
      {footer}
    </nav>
  )
}