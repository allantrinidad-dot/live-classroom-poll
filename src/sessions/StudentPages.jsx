import { useEffect, useRef, useState } from 'react'
import { ArrowRight, Check, CircleHelp, Clock3, DoorOpen, Flag, KeyRound } from 'lucide-react'
import AuthLayout from '../auth/AuthLayout.jsx'
import { getStudentClient } from '../lib/supabase.js'
import Skeleton from '../ui/Skeleton.jsx'
import { finished, joinCodePattern, joinPath, joinSession, studentLobbyPath } from './sessionData.js'
import useLobby from './useLobby.js'
import StudentBallot from './StudentBallot.jsx'
import QuestionProgress from './QuestionProgress.jsx'
import './sessions.css'
import { sitePath } from '../routes.js'

export function StudentJoin() {
  const initialCode = new URLSearchParams(window.location.search).get('code')?.trim().toUpperCase()
  const [code, setCode] = useState(joinCodePattern.test(initialCode ?? '') ? initialCode : '')
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)
  const pending = useRef(false)
  const configured = Boolean(getStudentClient())

  async function submit(event) {
    event.preventDefault()
    if (pending.current) return
    const form = event.currentTarget
    const values = new FormData(form)
    const sessionCode = values.get('code').trim().toUpperCase()
    const nickname = values.get('nickname').trim()

    if (!joinCodePattern.test(sessionCode)) {
      setError('Enter the six-character code from your host.')
      form.elements.code.focus()
      return
    }
    if (!nickname || Array.from(nickname).length > 40) {
      setError('Enter a nickname with 1 to 40 characters.')
      form.elements.nickname.focus()
      return
    }

    pending.current = true
    setBusy(true)
    setError('')
    try {
      const membership = await joinSession(sessionCode, nickname)
      if (membership) window.location.replace(sitePath(studentLobbyPath(membership.session_id)))
      else setError('Couldn’t join with that code. Check it with your host and try again in a moment.')
    } catch (failure) {
      setError(failure?.code === 'over_request_rate_limit'
        ? 'Too many attempts. Wait a little and try again.'
        : 'We couldn’t join the session. Check your connection and try again.')
    } finally {
      pending.current = false
      setBusy(false)
    }
  }

  return <AuthLayout variant="student"><div className="auth-card student-join-card">
    <span className="auth-symbol"><DoorOpen size={24} aria-hidden="true" /></span>
    <h1>Join a session</h1>
    <p className="intro">Enter your host’s code and a nickname for this session.</p>
    {!configured ? <p className="notice notice-error" role="alert">Student joining is unavailable right now.</p> :
      <form noValidate onSubmit={submit} aria-busy={busy}>
        <fieldset disabled={busy}>
          <div className="field">
            <label htmlFor="student-code"><KeyRound size={16} aria-hidden="true" /> Session code</label>
            <input id="student-code" name="code" value={code} onChange={event => setCode(event.target.value.toUpperCase())}
              className="student-entry-code" maxLength={6} autoCapitalize="characters" autoComplete="off" spellCheck={false} required />
          </div>
          <div className="field">
            <label htmlFor="student-nickname">Nickname</label>
            <input id="student-nickname" name="nickname" maxLength={40} autoComplete="off" required />
          </div>
          {error && <p className="notice notice-error" role="alert">{error}</p>}
          <button type="submit" className="primary-button student-join-button">
            {busy ? 'Joining…' : <>Join session <ArrowRight size={17} aria-hidden="true" /></>}
          </button>
        </fieldset>
      </form>}
  </div></AuthLayout>
}

function StudentEnd({ lobby }) {
  const heading = useRef(null)
  useEffect(() => heading.current?.focus(), [])
  return <div className="auth-card student-end">
    <span className="student-status-icon">{lobby ? <Flag size={25} aria-hidden="true" /> : <CircleHelp size={25} aria-hidden="true" />}</span>
    <h1 ref={heading} tabIndex={-1}>{lobby?.status === 'closed' && lobby.version > 1 ? 'Quiz complete'
      : lobby ? 'Session closed' : 'Session unavailable'}</h1>
    <p className="intro">{lobby ? 'This classroom session has ended.' : 'Use the code from your host to join from this browser.'}</p>
    <a href={sitePath(joinPath)} className="primary-button">Join another session</a>
  </div>
}

function StudentLobbyContent({ client, sessionId }) {
  const view = useLobby(client, 'student', sessionId)
  if (view.status === 'loading') return <Skeleton label="Restoring your session…" />
  if (view.status === 'error') return <div className="auth-card">
    <h1>Couldn’t load the session</h1><p className="intro" role="alert">Check your connection and try again.</p>
    <button type="button" className="primary-button" onClick={view.reload}>Try again</button>
  </div>
  if (!view.lobby || finished(view.lobby)) return <StudentEnd lobby={view.lobby} />

  const started = Boolean(view.lobby.opened_at)
  const poll = view.lobby.poll
  const paused = view.error || view.liveError
  return <div className="auth-card student-lobby">
    <QuestionProgress progress={poll?.progress} />
    {paused && <div className={'notice lobby-notice live-connection' + (view.error ? ' notice-error' : '')} role="status">
      <span>{view.liveError ? 'Reconnecting to live updates…' : 'Couldn’t check the latest question.'}</span>
      {view.error && <> <button type="button" className="text-button" onClick={view.reload}>Try again</button></>}
    </div>}
    {poll?.question ? (
      <StudentBallot key={poll.question.id} client={client} sessionId={sessionId} poll={poll}
        reload={view.reload} paused={paused} />
    ) : <>
      <span className="student-status-icon"><Check size={25} aria-hidden="true" /></span>
      <h1>You joined the session</h1>
      <p className="intro student-name">Joined as <strong>{view.lobby.nickname}</strong>.</p>
      <p className="notice student-wait" role="status"><Clock3 size={18} aria-hidden="true" />
        {started ? 'Session started. Wait for your host.' : 'Waiting for your host to start.'}
      </p>
    </>}
    <div className="auth-footer"><a href={sitePath(joinPath)}>Join another session</a></div>
  </div>
}

export function StudentLobby({ sessionId }) {
  const client = getStudentClient()
  return <AuthLayout variant="student">{client ? <StudentLobbyContent client={client} sessionId={sessionId} /> :
    <div className="auth-card"><h1>Session unavailable</h1><p>Student joining is unavailable right now.</p></div>}
  </AuthLayout>
}
