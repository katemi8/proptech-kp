import { useEffect, useState } from 'react'
import { fetchUkProfile } from '../lib/authApi'
import { ResidentCabinet, residentLogout } from './ResidentCabinet'
import { UkCabinet, ukLogout } from './UkCabinet'

export function HomePage() {
  const [role, setRole] = useState<'uk' | 'resident' | null>(null)
  const [error, setError] = useState('')

  useEffect(() => {
    void fetchUkProfile()
      .then((profile) => setRole(profile ? 'uk' : 'resident'))
      .catch((err) => setError(err instanceof Error ? err.message : 'Не удалось определить роль'))
  }, [])

  if (error) {
    return <main className="flex min-h-svh items-center justify-center px-4 text-red-700">{error}</main>
  }
  if (!role) {
    return <main className="flex min-h-svh items-center justify-center text-pine-800">Загрузка…</main>
  }
  if (role === 'uk') return <UkCabinet onLogout={ukLogout} />
  return <ResidentCabinet onLogout={residentLogout} />
}
