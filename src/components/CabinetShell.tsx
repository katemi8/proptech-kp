import type { ReactNode } from 'react'

type CabinetTitle = string | ReactNode

/** Обёртка кабинета: ширина экрана, safe-area, без горизонтального скролла. */
export function CabinetShell({
  children,
  bottomPad = true,
}: {
  children: ReactNode
  bottomPad?: boolean
}) {
  return (
    <div
      className={`cabinet-shell box-border min-h-svh w-full max-w-full overflow-x-clip bg-sand-50 pl-[env(safe-area-inset-left)] pr-[env(safe-area-inset-right)] ${
        bottomPad ? 'pb-[calc(5.25rem+env(safe-area-inset-bottom))] md:pb-0' : ''
      }`}
    >
      {children}
    </div>
  )
}

export function CabinetHeader({
  title,
  subtitle,
  center,
  actions,
  maxWidthClass = 'max-w-lg md:max-w-3xl',
}: {
  title: CabinetTitle
  subtitle?: string
  center?: ReactNode
  actions?: ReactNode
  maxWidthClass?: string
}) {
  return (
    <header className="overflow-visible border-b border-pine-100 bg-white pt-[max(0.5rem,env(safe-area-inset-top))]">
      <div
        className={`mx-auto box-border flex w-full flex-col gap-3 overflow-visible px-3 py-3 sm:px-4 sm:py-4 md:flex-row md:items-center md:justify-between ${maxWidthClass}`}
      >
        <div className="min-w-0 overflow-visible md:max-w-[40%] md:flex-shrink-0">
          <div className="text-base font-semibold leading-snug text-pine-900 break-words sm:text-lg">{title}</div>
          {subtitle && <p className="mt-0.5 text-sm text-stone-600 sm:text-base">{subtitle}</p>}
        </div>
        {center && <div className="hidden min-w-0 flex-1 justify-center md:flex">{center}</div>}
        {actions && <div className="flex shrink-0 items-center gap-2 self-start md:self-center">{actions}</div>}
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