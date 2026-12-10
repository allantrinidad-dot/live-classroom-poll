import { lazy, Suspense, useEffect, useRef, useState } from 'react'
import { History, LayoutGrid, LogOut } from 'lucide-react'
import { supabase } from '../lib/supabase.js'
import Brand from '../ui/Brand.jsx'
import Skeleton from '../ui/Skeleton.jsx'
import ThemeToggle from '../ui/ThemeToggle.jsx'
import QuizEditor from '../quizzes/QuizEditor.jsx'
import QuizList from '../quizzes/QuizList.jsx'
import { historyPath } from '../results/resultsData.js'
import '../quizzes/quizzes.css'
import { dashboardPath, logoutPath, signOut } from './auth.js'
import { sitePath } from '../routes.js'

const HostLobby = lazy(() => import('../sessions/HostLobby.jsx'))

const HostResults = lazy(() => import('../results/HostResults.jsx'))
const SessionHistory = lazy(() => import('../results/SessionHistory.jsx'))

function HostContent({ quizId, sessionId, resultsId, history }) {
  if (resultsId) return <HostResults sessionId={resultsId} />
  if (history) return <SessionHistory />
  if (sessionId) return <HostLobby sessionId={sessionId} />
  return quizId ? <QuizEditor quizId={quizId} /> : <QuizList />
}

export function HostDashboard({ user, quizId, sessionId, resultsId, history }) {
  const [profile, setProfile] = useState({ status: 'loading' })
  const [attempt, setAttempt] = useState(0)
  const userId = user.id
  const suggestedName = user.user_metadata?.display_name

  useEffect(() => {
    const controller = new AbortController()

    async function loadProfile() {
      try {
        let { data, error } = await supabase.from('host_profiles').select('display_name')
          .eq('id', userId).abortSignal(controller.signal).maybeSingle()
        if (error) throw error
        if (controller.signal.aborted) return

        if (!data) {
          const displayName = typeof suggestedName === 'string' ? Array.from(suggestedName.trim()).slice(0, 80).join('') : ''
          const saved = await supabase.rpc('save_host_profile', { host_name: displayName || 'Host' })
            .abortSignal(controller.signal)
          if (saved.error) throw saved.error
          const profileResult = await supabase.from('host_profiles').select('display_name')
            .eq('id', userId).abortSignal(controller.signal).single()
          data = profileResult.data
          error = profileResult.error
          if (error) throw error
        }
        if (!controller.signal.aborted) setProfile({ status: 'ready', name: data.display_name })
      } catch {
        if (!controller.signal.aborted) setProfile({ status: 'unavailable' })
      }
    }

    void loadProfile()
    return () => controller.abort()
  }, [userId, suggestedName, attempt])

  return (
    <>
      <a className="skip-link" href="#main">Skip to content</a>
      <header className="topbar host-topbar">
        <Brand />
        <div className="host-actions">
          <nav className="workspace-nav" aria-label="Host workspace">
            <a href={sitePath(dashboardPath)} aria-current={!history && !quizId && !sessionId && !resultsId ? 'page' : undefined}>
              <LayoutGrid size={17} aria-hidden="true" /> Quizzes
            </a>
            <a href={sitePath(historyPath)} aria-current={history ? 'page' : undefined}>
              <History size={17} aria-hidden="true" /> Session history
            </a>
          </nav>
          <ThemeToggle />
          <a className="host-action secondary host-logout" aria-label="Sign out" href={sitePath(logoutPath)}>
            <LogOut size={17} aria-hidden="true" /> <span>Sign out</span>
          </a>
        </div>
      </header>
      <main id="main" className="page" tabIndex={-1}>
        {((!quizId && !sessionId && !resultsId && !history) || profile.status !== 'ready') && <section className="host-hero" aria-labelledby="dashboard-title">
          <h1 id="dashboard-title">Host dashboard</h1>
          {profile.status === 'loading' && <Skeleton compact label="Loading host profile…" />}
          {profile.status === 'ready' && <p>Welcome, {profile.name}.</p>}
          {profile.status === 'ready' && new URLSearchParams(window.location.search).get('email') === 'confirmed' &&
            <p className="notice" role="status">Your email is confirmed.</p>}
          {profile.status === 'unavailable' && <>
            <p className="notice notice-error" role="alert">We couldn’t load your host profile.</p>
            <button className="text-button" type="button" onClick={() => {
              setProfile({ status: 'loading' })
              setAttempt(value => value + 1)
            }}>Try again</button>
          </>}
        </section>}
        {profile.status === 'ready' && <Suspense fallback={<Skeleton label="Loading host page…" count={2} />}>
          <HostContent quizId={quizId} sessionId={sessionId} resultsId={resultsId} history={history} />
        </Suspense>}
      </main>
    </>
  )
}

export function HostSignOut() {
  const pending = useRef(false)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')

  async function submit() {
    if (pending.current) return
    pending.current = true
    setBusy(true)
    setError('')
    try {
      await signOut()
    } catch {
      setError('We couldn’t sign you out. Try again.')
      pending.current = false
      setBusy(false)
    }
  }

  return <div className="auth-card">
    <h1>Sign out</h1>
    <p className="intro">End your host session in this browser.</p>
    {error && <p className="notice notice-error" role="alert">{error}</p>}
    <button className="primary-button" type="button" onClick={submit} disabled={busy}>{busy ? 'Signing out…' : 'Sign out'}</button>
    <div className="auth-footer"><a href={sitePath(dashboardPath)}>Back to dashboard</a></div>
  </div>
}
