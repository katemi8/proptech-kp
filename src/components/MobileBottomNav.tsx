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
      className={`fixed bottom-0 left-0 right-0 z-20 box-border w-full border-t border-pine-100 bg-white pb-[max(0.25rem,env(safe-area-inset-bottom))] pl-[env(safe-area-inset-left)] pr-[env(safe-area-inset-right)] ${className}`.trim()}
      aria-label="Разделы"
    >
      <div
        className="mx-auto grid w-full max-w-lg min-w-0 gap-0.5 px-1 md:max-w-3xl"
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
              className={`relative flex min-h-[3.25rem] min-w-0 flex-col items-center justify-center gap-0.5 rounded-xl px-0.5 py-1.5 transition-colors ${
                active
                  ? 'bg-pine-200/70 font-semibold text-pine-900 ring-2 ring-inset ring-pine-500/35'
                  : 'text-stone-500 hover:bg-stone-50'
              }`}
            >
              <span className="relative inline-flex h-5 w-5 shrink-0 items-center justify-center">
                <Icon
                  className={`h-5 w-5 ${active ? 'text-pine-800' : 'text-stone-500'}`}
                  strokeWidth={active ? 2.25 : 2}
                  aria-hidden
                />
                {badge && !active && (
                  <span
                    className="pointer-events-none absolute right-0 top-0 h-2 w-2 translate-x-1/2 -translate-y-1/2 rounded-full bg-amber-500 ring-2 ring-white"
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