import { lazy, Suspense, useEffect, useState } from 'react'
import type { Session } from '@supabase/supabase-js'
import { PageLoader } from './components/PageLoader'
import { SetupScreen } from './components/SetupScreen'
import { isSupabaseConfigured, supabase } from './lib/supabase'
import { writeAppHash } from './utils/appHash'

const AuthPage = lazy(() => import('./pages/AuthPage').then((m) => ({ default: m.AuthPage })))
const HomePage = lazy(() => import('./pages/HomePage').then((m) => ({ default: m.HomePage })))

function hideStaticSplash() {
  document.getElementById('app-splash')?.remove()
}

export default function App() {
  const [session, setSession] = useState<Session | null>(null)
  const [ready, setReady] = useState(!isSupabaseConfigured)
  const [slowBoot, setSlowBoot] = useState(false)

  useEffect(() => {
    if (!ready) return
    hideStaticSplash()
  }, [ready])

  useEffect(() => {
    if (!supabase) return
    let booted = false
    const finishBoot = (nextSession: Session | null) => {
      if (booted) return
      booted = true
      setSession(nextSession)
      setReady(true)
    }

    const slowTimer = window.setTimeout(() => setSlowBoot(true), 6000)
    const hardTimer = window.setTimeout(() => finishBoot(null), 15_000)

    const { data } = supabase.auth.onAuthStateChange((event, nextSession) => {
      if (event === 'INITIAL_SESSION') {
        finishBoot(nextSession)
        return
      }
      if (event === 'SIGNED_IN' && nextSession) {
        writeAppHash('home')
      }
      setSession(nextSession)
    })

    void supabase.auth.getSession().then(({ data: sessionData }) => {
      if (!booted) finishBoot(sessionData.session)
    })

    return () => {
      window.clearTimeout(slowTimer)
      window.clearTimeout(hardTimer)
      data.subscription.unsubscribe()
    }
  }, [])

  if (!isSupabaseConfigured) return <SetupScreen />
  const bootLabel = slowBoot ? 'Долго отвечает сервер… проверьте интернет' : 'Проверяем вход…'
  if (!ready) return <PageLoader label={bootLabel} />
  return (
    <Suspense fallback={<PageLoader />}>
      {session ? <HomePage session={session} /> : <AuthPage />}
    </Suspense>
  )
}
