import { lazy, Suspense, useEffect, useState } from 'react'
import type { Session } from '@supabase/supabase-js'
import { PageLoader } from './components/PageLoader'
import { SetupScreen } from './components/SetupScreen'
import { isSupabaseConfigured, supabase } from './lib/supabase'

const AuthPage = lazy(() => import('./pages/AuthPage').then((m) => ({ default: m.AuthPage })))
const HomePage = lazy(() => import('./pages/HomePage').then((m) => ({ default: m.HomePage })))

function hideStaticSplash() {
  document.getElementById('app-splash')?.remove()
}

export default function App() {
  const [session, setSession] = useState<Session | null>(null)
  const [ready, setReady] = useState(!isSupabaseConfigured)

  useEffect(() => {
    hideStaticSplash()
  }, [])

  useEffect(() => {
    if (!supabase) return
    void supabase.auth.getSession().then(({ data }) => {
      setSession(data.session)
      setReady(true)
    })
    const { data } = supabase.auth.onAuthStateChange((_event, nextSession) => {
      setSession(nextSession)
    })
    return () => data.subscription.unsubscribe()
  }, [])

  if (!isSupabaseConfigured) return <SetupScreen />
  if (!ready) return <PageLoader label="Проверяем вход…" />
  return (
    <Suspense fallback={<PageLoader />}>
      {session ? <HomePage session={session} /> : <AuthPage />}
    </Suspense>
  )
}
