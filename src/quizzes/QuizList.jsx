import { useEffect, useState } from 'react'
import { ArrowUpRight, BookOpen, Plus } from 'lucide-react'
import Skeleton from '../ui/Skeleton.jsx'
import QuizDialog, { QuizDetailsFields, readQuizDetails } from './QuizDialog.jsx'
import { listQuizzes, quizPath, saveQuiz } from './quizData.js'
import { sitePath } from '../routes.js'

const dateFormat = new Intl.DateTimeFormat(undefined, { dateStyle: 'medium' })

export function QuizStatus({ frozen }) {
  return <span className={'quiz-status' + (frozen ? ' locked' : '')}>{frozen ? 'Locked' : 'Draft'}</span>
}

export default function QuizList() {
  const [state, setState] = useState({ status: 'loading', quizzes: [] })
  const [attempt, setAttempt] = useState(0)
  const [creating, setCreating] = useState(false)

  useEffect(() => {
    const controller = new AbortController()
    void listQuizzes(controller.signal).then(quizzes => {
      if (!controller.signal.aborted) setState({ status: 'ready', quizzes })
    }).catch(() => {
      if (!controller.signal.aborted) setState({ status: 'error', quizzes: [] })
    })
    return () => controller.abort()
  }, [attempt])

  return (
    <section className="quiz-section" aria-labelledby="quiz-list-heading">
      <div className="quiz-heading">
        <h2 id="quiz-list-heading">Your quizzes</h2>
        <button className="host-action" type="button" onClick={() => setCreating(true)}
          disabled={state.status !== 'ready'}><Plus size={18} aria-hidden="true" /> New quiz</button>
      </div>
      {state.status === 'loading' && <Skeleton label="Loading quizzes…" count={2} compact />}
      {state.status === 'error' && <div className="quiz-empty">
        <p role="alert">We couldn’t load your quizzes.</p>
        <button type="button" className="host-action secondary" onClick={() => {
          setState(current => ({ ...current, status: 'loading' }))
          setAttempt(value => value + 1)
        }}>Try again</button>
      </div>}
      {state.status === 'ready' && (state.quizzes.length ? (
        <ul className="quiz-grid" role="list">
          {state.quizzes.map(quiz => (
            <li key={quiz.id}>
              <a href={sitePath(quizPath(quiz.id))} className="quiz-card">
                <div className="quiz-card-top">
                  <span className="quiz-card-icon"><BookOpen size={21} aria-hidden="true" /></span>
                  <QuizStatus frozen={quiz.frozen_at} />
                </div>
                <h3>{quiz.title}</h3>
                {quiz.description && <p>{quiz.description}</p>}
                <div className="quiz-card-footer">
                  <time dateTime={quiz.updated_at}>Updated {dateFormat.format(new Date(quiz.updated_at))}</time>
                  <ArrowUpRight size={19} aria-hidden="true" />
                </div>
              </a>
            </li>
          ))}
        </ul>
      ) : <div className="quiz-empty"><BookOpen size={24} aria-hidden="true" />
        <h3>No quizzes yet</h3><p>Create a quiz to start writing questions.</p>
        <button className="host-action secondary" type="button" onClick={() => setCreating(true)}>Create your first quiz</button>
      </div>)}
      {creating && <QuizDialog title="Create quiz" action="Create quiz" failure="We couldn’t create the quiz. Try again."
        onClose={() => setCreating(false)} onSubmit={async form => {
          const quiz = await saveQuiz(null, readQuizDetails(form))
          window.location.assign(sitePath(quizPath(quiz.id)))
        }}><QuizDetailsFields /></QuizDialog>}
    </section>
  )
}
