import { useEffect, useState } from 'react'
import { ArrowUpRight, Play } from 'lucide-react'
import Skeleton from '../ui/Skeleton.jsx'
import './sessions.css'
import QuizDialog from '../quizzes/QuizDialog.jsx'
import { hostLobbyPath, launchSession, listSessions, sessionError, sessionState } from './sessionData.js'
import { sitePath } from '../routes.js'

const dateFormat = new Intl.DateTimeFormat(undefined, { dateStyle: 'medium', timeStyle: 'short' })

export default function QuizSessions({ quiz }) {
  const [state, setState] = useState({ status: 'loading', sessions: [] })
  const [attempt, setAttempt] = useState(0)
  const [launching, setLaunching] = useState(false)

  useEffect(() => {
    const controller = new AbortController()
    void listSessions(quiz.id, controller.signal).then(sessions => {
      if (!controller.signal.aborted) setState({ status: 'ready', sessions })
    }).catch(() => {
      if (!controller.signal.aborted) setState({ status: 'error', sessions: [] })
    })
    return () => controller.abort()
  }, [quiz.id, attempt])

  return (
    <section className="quiz-section" aria-labelledby="quiz-sessions-heading">
      <div className="quiz-heading">
        <h2 id="quiz-sessions-heading">Sessions</h2>
        <button type="button" className="host-action" onClick={() => setLaunching(true)} disabled={!quiz.questions.length}>
          <Play size={17} aria-hidden="true" /> Launch session
        </button>
      </div>
      {!quiz.questions.length && <p className="session-help">Add a complete question to launch a session.</p>}
      {state.status === 'loading' && <Skeleton label="Loading sessions…" compact />}
      {state.status === 'error' && <div className="quiz-empty">
        <p role="alert">We couldn’t load this quiz’s sessions.</p>
        <button className="host-action secondary" type="button" onClick={() => {
          setState({ status: 'loading', sessions: [] })
          setAttempt(value => value + 1)
        }}>Try again</button>
      </div>}
      {state.status === 'ready' && (state.sessions.length ? (
        <ul className="session-list">
          {state.sessions.map(session => (
            <li key={session.id}>
              <a href={sitePath(hostLobbyPath(session.id))}>
                <span><time dateTime={session.created_at}>{dateFormat.format(new Date(session.created_at))}</time>
                  <span className="session-state">{sessionState(session)}</span></span>
                <ArrowUpRight size={18} aria-hidden="true" />
              </a>
            </li>
          ))}
        </ul>
      ) : <div className="quiz-empty"><p>No sessions yet.</p></div>)}
      {launching && <QuizDialog title="Launch session" action="Launch session"
        intro="This opens a lobby with a join code and locks the quiz to preserve its session history."
        onClose={() => setLaunching(false)} failure="We couldn’t launch the session. Try again."
        onSubmit={async () => {
          try {
            const session = await launchSession(quiz.id)
            window.location.assign(sitePath(hostLobbyPath(session.id)))
          } catch (error) {
            throw { validation: sessionError(error, 'We couldn’t launch the session. Try again.') }
          }
        }} />}
    </section>
  )
}
