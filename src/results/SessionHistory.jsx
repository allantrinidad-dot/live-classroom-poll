import { useEffect, useState } from 'react'
import { ArrowLeft, ArrowUpRight, BarChart3, CalendarDays, History, UsersRound } from 'lucide-react'
import { dashboardPath } from '../auth/auth.js'
import Skeleton from '../ui/Skeleton.jsx'
import { readHistory, resultsPath, sessionDate, wholeNumber } from './resultsData.js'
import './results.css'
import { sitePath } from '../routes.js'

export default function SessionHistory() {
  const [request, setRequest] = useState({ cursor: null })
  const [view, setView] = useState({ status: 'loading', entries: [], next: null })

  useEffect(() => {
    const controller = new AbortController()
    readHistory(request.cursor, controller.signal).then(page => {
      if (controller.signal.aborted) return
      setView(previous => ({
        status: 'ready',
        entries: request.cursor ? [...previous.entries, ...page.entries] : page.entries,
        next: page.next,
      }))
    }).catch(() => {
      if (!controller.signal.aborted) setView(previous => ({ ...previous, status: 'error' }))
    })
    return () => controller.abort()
  }, [request])

  function load(cursor) {
    setView(previous => ({ ...previous, status: 'loading' }))
    setRequest({ cursor })
  }

  return <div className="results-page">
    <nav className="results-nav" aria-label="Dashboard navigation">
      <a className="host-action secondary" href={sitePath(dashboardPath)}><ArrowLeft size={16} aria-hidden="true" /> Host dashboard</a>
    </nav>
    <header className="results-hero">
      <div>
        <h1>Session history</h1>
        <p>Review saved results from your closed and expired sessions.</p>
      </div>
      <span className="results-hero-icon" aria-hidden="true"><History size={42} /></span>
    </header>
    {view.entries.length > 0 && <ul className="history-list" role="list" aria-label="Completed sessions">
      {view.entries.map(entry => (
        <li key={entry.id}>
          <a href={sitePath(resultsPath(entry.id))}>
            <span className="history-entry-icon" aria-hidden="true"><BarChart3 size={18} /></span>
            <div className="history-entry">
              <h2>{entry.quiz_title}</h2>
              <div className="history-details">
                <span><CalendarDays size={16} aria-hidden="true" /> <time dateTime={entry.ended_at}>{sessionDate.format(new Date(entry.ended_at))}</time></span>
                <span><UsersRound size={16} aria-hidden="true" /> {wholeNumber.format(entry.participant_count)}
                  {' '}{entry.participant_count === 1 ? 'participant' : 'participants'}</span>
              </div>
            </div>
            <span className="history-end">
              <span className="session-state">{entry.status === 'closed' ? 'Closed' : 'Expired'}</span>
              <ArrowUpRight size={19} aria-hidden="true" />
            </span>
          </a>
        </li>
      ))}
    </ul>}
    {view.status === 'loading' && <Skeleton compact label="Loading session history…" />}
    {view.status === 'error' && <div className="quiz-empty">
      <p role="alert">We couldn’t load your session history.</p>
      <button type="button" className="host-action secondary" onClick={() => load(request.cursor)}>Try again</button>
    </div>}
    {view.status === 'ready' && (view.next ? <button className="host-action secondary" type="button" onClick={() => load(view.next)}>Load more sessions</button>
      : !view.entries.length && <div className="quiz-empty">
        <h2>No completed sessions yet</h2><p>Results appear here when your first session ends.</p>
        <a className="host-action secondary" href={sitePath(dashboardPath)}>Go to your quizzes</a>
      </div>)}
  </div>
}
