import type { ReactNode } from 'react'

type CabinetTitle = string | ReactNode

/** Обёртка кабинета: ширина экрана, safe-area, без горизонтального скролла. */
export function CabinetShell({
  children,
  bottomPad = true,
  bottomPadUntil = 'md',
}: {
  children: ReactNode
  bottomPad?: boolean
  /** До какого брейкпоинта оставлять отступ под нижний таб-бар (`md` | `lg`). */
  bottomPadUntil?: 'md' | 'lg'
}) {
  const bottomPadClass =
    bottomPadUntil === 'lg'
      ? 'pb-[calc(5.25rem+env(safe-area-inset-bottom))] lg:pb-0'
      : 'pb-[calc(5.25rem+env(safe-area-inset-bottom))] md:pb-0'
  return (
    <div
      className={`cabinet-shell box-border min-h-svh w-full max-w-full overflow-x-clip bg-sand-50 pl-[env(safe-area-inset-left)] pr-[env(safe-area-inset-right)] ${
        bottomPad ? bottomPadClass : ''
      }`}
    >
      {children}
    </div>
  )
}

export function CabinetHeader({
  title,
  subtitle,
  leading,
  center,
  actions,
  maxWidthClass = 'max-w-lg md:max-w-3xl',
  centerFrom = 'md',
  headerClassName = '',
  innerClassName = '',
}: {
  title?: CabinetTitle
  subtitle?: string
  /** Заменяет title/subtitle (кастомный левый блок). */
  leading?: ReactNode
  center?: ReactNode
  actions?: ReactNode
  maxWidthClass?: string
  centerFrom?: 'md' | 'lg'
  headerClassName?: string
  innerClassName?: string
}) {
  const rowFrom = centerFrom === 'lg' ? 'lg:flex-row lg:items-center lg:justify-between lg:gap-4' : 'md:flex-row md:items-center md:justify-between'
  const centerVisible = centerFrom === 'lg' ? 'hidden lg:flex' : 'hidden md:flex'
  const actionsAlign = centerFrom === 'lg' ? 'lg:self-center' : 'md:self-center'
  const titleShrink = centerFrom === 'lg' ? 'lg:shrink-0' : 'md:flex-shrink'
  return (
    <header
      className={`overflow-visible border-b border-pine-100 bg-white pt-[max(0.5rem,env(safe-area-inset-top))] ${headerClassName}`}
    >
      <div
        className={`mx-auto box-border flex w-full flex-col gap-3 overflow-visible py-3 sm:py-4 ${rowFrom} ${maxWidthClass} ${innerClassName}`}
      >
        <div className={`min-w-0 overflow-hidden ${leading ? titleShrink : `flex-1 ${titleShrink}`}`}>
          {leading ?? (
            <>
              <div className="truncate text-base font-semibold leading-snug text-pine-900 sm:text-lg">{title}</div>
              {subtitle && <p className="mt-0.5 truncate text-sm text-stone-600 sm:text-base">{subtitle}</p>}
            </>
          )}
        </div>
        {center && <div className={`min-w-0 flex-1 justify-center ${centerVisible}`}>{center}</div>}
        {actions && <div className={`flex shrink-0 items-center gap-2 self-start ${actionsAlign}`}>{actions}</div>}
      </div>
    </header>
  )
}

export function CabinetMain({
  children,
  className = '',
}: {
  children: ReactNode
  className?: string
}) {
  return (
    <main
      className={`mx-auto box-border w-full min-w-0 max-w-lg px-3 py-4 sm:px-4 sm:py-6 md:max-w-3xl ${className}`.trim()}
    >
      {children}
    </main>
  )
}