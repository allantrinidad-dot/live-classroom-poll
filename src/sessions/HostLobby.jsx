import { useRef, useState } from 'react'
import { ArrowLeft, Clipboard, Link2, ListChecks, Play, RefreshCw, UsersRound } from 'lucide-react'
import { dashboardPath } from '../auth/auth.js'
import { supabase } from '../lib/supabase.js'
import QuizDialog from '../quizzes/QuizDialog.jsx'
import { quizPath } from '../quizzes/quizData.js'
import Skeleton from '../ui/Skeleton.jsx'
import { beginSession, closeSession, finished, joinPath, openFirstQuestion, sessionError, sessionState } from './sessionData.js'
import useLobby from './useLobby.js'

const clockFormat = new Intl.DateTimeFormat(undefined, { timeStyle: 'short' })

function InvitePanel({ lobby }) {
  const [announcement, setAnnouncement] = useState(null)
  const invite = new URL(joinPath, window.location.origin)
  invite.searchParams.set('code', lobby.join_code)

  async function copy(text, label) {
    try {
      await navigator.clipboard.writeText(text)
      setAnnouncement({ text: label + ' copied.' })
    } catch {
      setAnnouncement({ text: 'Copy the value directly from its field.', error: true })
    }
  }

  return (
    <section className="lobby-panel" aria-labelledby="invite-heading">
      <h2 id="invite-heading">Invite students</h2>
      <div className="field">
        <label htmlFor="lobby-code">Session code</label>
        <input id="lobby-code" className="session-code" readOnly value={lobby.join_code} onFocus={event => event.target.select()} />
      </div>
      <button type="button" className="host-action secondary" onClick={() => copy(lobby.join_code, 'Session code')}>
        <Clipboard size={17} aria-hidden="true" /> Copy code
      </button>
      <div className="field invite-link-field">
        <label htmlFor="lobby-link">Student invitation link</label>
        <input id="lobby-link" readOnly value={invite.href} onFocus={event => event.target.select()} />
      </div>
      <button type="button" className="host-action secondary" onClick={() => copy(invite.href, 'Invitation link')}>
        <Link2 size={17} aria-hidden="true" /> Copy invitation link
      </button>
      {announcement && <p className={'notice lobby-notice' + (announcement.error ? ' notice-error' : '')}
        role={announcement.error ? 'alert' : 'status'}>{announcement.text}</p>}
    </section>
  )
}

export default function HostLobby({ sessionId }) {
  const view = useLobby(supabase, 'host', sessionId)
  const [closing, setClosing] = useState(false)
  const [starting, setStarting] = useState(false)
  const [message, setMessage] = useState('')
  const pendingStart = useRef(false)
  const lobby = view.lobby
  const ended = lobby && finished(lobby)

  async function begin(openQuestion = false) {
    if (pendingStart.current) return
    pendingStart.current = true
    setStarting(true)
    setMessage('')
    try {
      if (openQuestion) await openFirstQuestion(sessionId, lobby.quiz_id)
      else await beginSession(sessionId)
      await view.reload()
    } catch (error) {
      setMessage(sessionError(error, openQuestion ? 'We couldn’t open the first question. Try again.' : 'We couldn’t start this session. Try again.'))
    } finally {
      pendingStart.current = false
      setStarting(false)
    }
  }

  return (
    <>
      <nav className="quiz-back" aria-label="Session navigation">
        <a href={lobby ? quizPath(lobby.quiz_id) : dashboardPath}><ArrowLeft size={17} aria-hidden="true" />
          {lobby ? 'Back to quiz' : 'All quizzes'}</a>
      </nav>
      {view.status === 'loading' && <Skeleton label="Loading session lobby…" count={2} />}
      {view.status === 'missing' && <div className="quiz-empty">
        <h1>Session unavailable</h1><p>This session may be private or unavailable.</p>
      </div>}
      {view.status === 'error' && <div className="quiz-empty">
        <h1>Couldn’t load the lobby</h1><p role="alert">Check your connection and try again.</p>
        <button type="button" className="host-action secondary" onClick={view.reload}>Try again</button>
      </div>}
      {lobby && <>
        <header className="host-hero lobby-hero">
          <div>
            <span className="session-state" role="status">{lobby.status === 'open' && !ended ? 'Voting open' : sessionState(lobby)}</span>
            <h1>Session lobby</h1>
            <p>{lobby.quiz_title}</p>
            {!ended && <p>Code expires at <time dateTime={lobby.expires_at}>{clockFormat.format(new Date(lobby.expires_at))}</time>.</p>}
          </div>
          {!ended && <div className="quiz-editor-actions">
            {!lobby.opened_at && <button type="button" className="host-action" disabled={starting} onClick={() => begin()}>
              <Play size={17} aria-hidden="true" /> {starting ? 'Starting…' : 'Start session'}
            </button>}
            {lobby.opened_at && lobby.status === 'lobby' && <button type="button" className="host-action"
              disabled={starting} onClick={() => begin(true)}>
              <ListChecks size={17} aria-hidden="true" /> {starting ? 'Opening…' : 'Open first question'}
            </button>}
            <button type="button" className="host-action secondary danger-text" disabled={starting}
              onClick={() => setClosing(true)}>Close session</button>
          </div>}
        </header>
        {message && <p className="notice notice-error lobby-notice" role="alert">{message}</p>}
        {view.error && <p className="notice notice-error lobby-notice" role="alert">The latest lobby information couldn’t be loaded.</p>}
        {!ended && view.liveError && <p className="notice lobby-notice" role="status">
          Live lobby updates are unavailable. Use Refresh participants to check for changes.
        </p>}
        <div className={'lobby-grid' + (ended ? ' single' : '')}>
          {!ended && <InvitePanel lobby={lobby} />}
          <section className="lobby-panel" aria-labelledby="participants-heading">
            <div className="quiz-heading">
              <h2 id="participants-heading">Participants <span className="participant-count">{lobby.participants.length}</span></h2>
              <button type="button" className="host-action secondary icon-action" aria-label="Refresh participants"
                title="Refresh participants" onClick={view.reload}><RefreshCw size={17} aria-hidden="true" /></button>
            </div>
            {lobby.participants.length ? <ul className="participant-list">
              {lobby.participants.map(participant => (
                <li key={participant.id}>
                  <span className="participant-avatar" aria-hidden="true">{Array.from(participant.nickname)[0].toUpperCase()}</span>
                  <span>{participant.nickname}</span>
                </li>
              ))}
            </ul> : <div className="quiz-empty"><UsersRound size={22} aria-hidden="true" /><p>No students have joined yet.</p></div>}
          </section>
        </div>
      </>}
      {closing && <QuizDialog title="Close session" action="Close session" danger
        intro="Students will no longer be able to join. The quiz and session history are saved."
        failure="We couldn’t close the session. Try again." onClose={() => setClosing(false)}
        onSubmit={async () => {
          try {
            await closeSession(sessionId)
            await view.reload()
          } catch (error) {
            throw { validation: sessionError(error, 'We couldn’t close the session. Try again.') }
          }
        }} />}
    </>
  )
}
