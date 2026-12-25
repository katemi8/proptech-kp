export function SuccessNotice({ children }: { children: string }) {
  return (
    <p className="rounded-xl bg-emerald-50 px-3 py-3 text-sm font-medium text-emerald-800" role="status">
      {children}
    </p>
  )
}