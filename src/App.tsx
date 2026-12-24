import { useEffect, useState } from 'react'
import type { Session } from '@supabase/supabase-js'
import { SetupScreen } from './components/SetupScreen'
import { isSupabaseConfigured, supabase } from './lib/supabase'
import { AuthPage } from './pages/AuthPage'
import { HomePage } from './pages/HomePage'

export default function App() {
  const [session, setSession] = useState<Session | null>(null)
  const [ready, setReady] = useState(!isSupabaseConfigured)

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
  if (!ready) {
    return (
      <main className="flex min-h-svh items-center justify-center text-pine-800">Загрузка…</main>
    )
  }
  return session ? <HomePage /> : <AuthPage />
}
