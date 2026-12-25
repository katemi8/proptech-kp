import { lazy, Suspense, useEffect, useState } from 'react'
import type { Session } from '@supabase/supabase-js'
import { PageLoader } from '../components/PageLoader'
import { fetchUkProfile } from '../lib/authApi'
import { isResidentAuthEmail } from '../lib/supabase'
import { withTimeout } from '../utils/withTimeout'

const UkCabinet = lazy(() => import('./UkCabinet').then((m) => ({ default: m.UkCabinet })))
const ResidentCabinet = lazy(() =>
  import('./ResidentCabinet').then((m) => ({ default: m.ResidentCabinet })),
)

export function HomePage({ session }: { session: Session }) {
  const [role, setRole] = useState<'uk' | 'resident' | null>(null)
  const [error, setError] = useState('')

  useEffect(() => {
    if (isResidentAuthEmail(session.user.email)) {
      setRole('resident')
      return
    }
    void withTimeout(fetchUkProfile(session.user.id), 12_000, 'Supabase')
      .then((profile) => setRole(profile ? 'uk' : 'resident'))
      .catch((err) => setError(err instanceof Error ? err.message : 'Не удалось определить роль'))
  }, [session.user.email, session.user.id])

  if (error) {
    return <main className="flex min-h-svh items-center justify-center px-4 text-red-700">{error}</main>
  }
  if (!role) return <PageLoader label="Открываем кабинет…" />

  return (
    <Suspense fallback={<PageLoader label="Загружаем интерфейс…" />}>
      {role === 'uk' ? (
        <UkCabinet onLogout={ukLogout} />
      ) : (
        <ResidentCabinet onLogout={residentLogout} />
      )}
    </Suspense>
  )
}

async function ukLogout() {
  const { ukLogout } = await import('./UkCabinet')
  return ukLogout()
}

async function residentLogout() {
  const { residentLogout } = await import('./ResidentCabinet')
  return residentLogout()
}
