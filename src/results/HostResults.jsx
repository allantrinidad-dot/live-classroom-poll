import { useEffect, useRef, useState } from 'react'
import { Activity, ArrowLeft, BarChart3, CheckCheck, Maximize2, Minimize2, Radio, UsersRound } from 'lucide-react'
import { supabase } from '../lib/supabase.js'
import { finished, hostLobbyPath } from '../sessions/sessionData.js'
import useLobby from '../sessions/useLobby.js'
import Skeleton from '../ui/Skeleton.jsx'
import { percent, sessionDate, wholeNumber } from './resultsData.js'
import './results.css'
import { sitePath } from '../routes.js'

function Metric({ icon: Icon, label, value, detail }) {
  return <div className="result-metric">
    <dt><Icon size={18} aria-hidden="true" /> {label}</dt>
    <dd>{value}<span>{detail}</span></dd>
  </div>
}

function ResultChart({ question }) {
  if (!question) return <div className="quiz-empty"><p>There are no questions in this session.</p></div>

  return <figure className="result-chart" aria-labelledby="chart-title">
    <figcaption>
      <h2 id="chart-title">{question.prompt}</h2>
      <p className={question.submitted_votes ? 'chart-explanation' : undefined}>{question.submitted_votes
        ? 'Percentages are based on the answers submitted for this question.'
        : 'No votes have been submitted for this question.'}</p>
    </figcaption>
    <ul className="result-bars" role="list">
      {question.choices.map((choice, index) => (
        <li key={choice.id}>
          <div className="result-bar-label">
            <span><span className="result-choice-letter" aria-hidden="true">{String.fromCharCode(65 + index)}</span><span>{choice.label}</span></span>
            <span>{wholeNumber.format(choice.votes)} {choice.votes === 1 ? 'vote' : 'votes'}
              <strong>{percent(choice.votes, question.submitted_votes)}</strong></span>
          </div>
          <div className="result-track" aria-hidden="true">
            <div className="result-fill" style={{ '--vote-share': question.submitted_votes ? choice.votes / question.submitted_votes : 0 }} />
          </div>
        </li>
      ))}
    </ul>
  </figure>
}

export default function HostResults({ sessionId }) {
  const view = useLobby(supabase, 'results', sessionId)
  const [selection, setSelection] = useState('')
  const [presenting, setPresenting] = useState(false)
  const presentationButton = useRef(null)

  useEffect(() => {
    if (!presenting) return
    function exitOnEscape(event) {
      if (event.key !== 'Escape') return
      setPresenting(false)
      presentationButton.current?.focus()
    }
    window.addEventListener('keydown', exitOnEscape)
    return () => window.removeEventListener('keydown', exitOnEscape)
  }, [presenting])
  const report = view.lobby
  const archived = report && finished(report)
  const question = report?.questions.find(item => item.id === (selection || report.active_question_id)) ?? report?.questions[0]
  const received = question?.submitted_votes ?? 0
  const rate = percent(received, report?.participant_count)
  const heading = archived ? 'Session results' : 'Live results'
  const date = report && (report.closed_at ?? (archived ? report.expires_at : report.created_at))
  const connection = view.error ? 'Couldn’t load the latest results.' : 'Reconnecting to live results…'

  return <div className={'results-page' + (presenting ? ' presentation-view' : '')}>
    <div className="results-nav">
      {!presenting && <a className="host-action secondary" href={sitePath(hostLobbyPath(sessionId))}><ArrowLeft size={16} aria-hidden="true" /> Session lobby</a>}
      {report && <button ref={presentationButton} className="host-action secondary presentation-toggle" type="button"
        onClick={() => setPresenting(current => !current)}>
        {presenting ? <><Minimize2 size={18} aria-hidden="true" /> Exit presentation</> : <><Maximize2 size={18} aria-hidden="true" /> Present results</>}
      </button>}
    </div>
    {view.status === 'loading' && <Skeleton label="Loading results…" count={3} />}
    {view.status === 'missing' && <div className="quiz-empty">
      <h1>Results unavailable</h1><p>These results are unavailable to your host account.</p>
    </div>}
    {view.status === 'error' && <div className="quiz-empty">
      <h1>Couldn’t load results</h1><p role="alert">Check your connection and try again.</p>
      <button type="button" className="host-action secondary" onClick={view.reload}>Try again</button>
    </div>}
    {report && <>
      <header className="results-hero">
        <div>
          <span className="result-state"><Radio size={15} aria-hidden="true" /> {archived ? 'Archived' : view.liveError ? 'Connecting' : 'Live'}</span>
          <h1>{heading}</h1>
          <p>{report.quiz_title}<span className="result-date"> <span aria-hidden="true">·</span> {archived ? 'Ended' : 'Created'} <time dateTime={date}>{sessionDate.format(new Date(date))}</time></span></p>
        </div>
        <span className="results-hero-icon" aria-hidden="true"><BarChart3 size={42} /></span>
      </header>

      {(view.error || view.liveError) && <div className="notice lobby-notice result-connection" role="status">
        {connection} Showing the last saved totals.
        {view.error && <button type="button" className="text-button" onClick={view.reload}>Try again</button>}
      </div>}

      <dl className="result-metrics">
        <Metric icon={UsersRound} label="Total participants" value={wholeNumber.format(report.participant_count)} detail="Joined this session" />
        <Metric icon={CheckCheck} label="Submitted votes" value={wholeNumber.format(report.submitted_votes)} detail="Across all questions" />
        <Metric icon={Activity} label="Response rate" value={rate}
          detail={wholeNumber.format(received) + ' of ' + wholeNumber.format(report.participant_count) + ' for this question'} />
      </dl>
      <p className="visually-hidden" role="status">
        {wholeNumber.format(report.participant_count)} participants. {wholeNumber.format(report.submitted_votes)} votes overall.
        {question && ' Question response rate ' + rate + '.'}
      </p>

      {question && <div className="result-selector">
        <label htmlFor="result-question">Question</label>
        <select id="result-question" value={archived && !selection ? question.id : selection}
          onChange={event => setSelection(event.target.value)}>
          {!archived && <option value="">Follow active question</option>}
          {report.questions.map((item, index) => (
            <option value={item.id} key={item.id}>{index + 1}. {item.prompt}{item.id === report.active_question_id ? ' (active)' : ''}</option>
          ))}
        </select>
        <p>{wholeNumber.format(received)} {received === 1 ? 'response' : 'responses'} for this question</p>
      </div>}
      <ResultChart key={question?.id} question={question} />
    </>}
  </div>
}
