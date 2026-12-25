import type { ReactNode } from 'react'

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
      className={`cabinet-shell min-h-svh w-full overflow-x-hidden bg-sand-50 ${
        bottomPad ? 'pb-[calc(5.25rem+env(safe-area-inset-bottom))]' : ''
      }`}
    >
      {children}
    </div>
  )
}

export function CabinetHeader({
  title,
  subtitle,
  actions,
}: {
  title: string
  subtitle?: string
  actions?: ReactNode
}) {
  return (
    <header className="border-b border-pine-100 bg-white pt-[max(0.5rem,env(safe-area-inset-top))]">
      <div className="mx-auto flex w-full max-w-lg items-start justify-between gap-2 px-3 py-3 sm:px-4 sm:py-4">
        <div className="min-w-0 flex-1">
          <p className="text-base font-semibold leading-snug text-pine-900 break-words sm:text-lg">{title}</p>
          {subtitle && <p className="mt-0.5 text-sm text-stone-600 sm:text-base">{subtitle}</p>}
        </div>
        {actions && <div className="shrink-0">{actions}</div>}
      </div>
    </header>
  )
}

export function CabinetMain({ children }: { children: ReactNode }) {
  return (
    <main className="mx-auto w-full max-w-lg min-w-0 px-3 py-4 sm:px-4 sm:py-5">{children}</main>
  )
}