import { useEffect, useRef, useState } from 'react'
import { ArrowDown, ArrowLeft, ArrowUp, Copy, Eye, LockKeyhole, Pencil, Plus, Trash2 } from 'lucide-react'
import { dashboardPath } from '../auth/auth.js'
import Skeleton from '../ui/Skeleton.jsx'
import QuestionFields, { choiceLetter, readQuestion } from './QuestionFields.jsx'
import QuizDialog, { QuizDetailsFields, readQuizDetails } from './QuizDialog.jsx'
import { QuizStatus } from './QuizList.jsx'
import QuizSessions from '../sessions/QuizSessions.jsx'
import { deleteQuestion, deleteQuiz, duplicateQuiz, loadQuiz, quizError, quizPath, reorderQuestions, saveQuestion, saveQuiz } from './quizData.js'
import { sitePath } from '../routes.js'

function QuestionPreview({ question, onClose }) {
  return <QuizDialog title="Question preview" onClose={onClose}>
    <div className="question-preview">
      <h3>{question.prompt}</h3>
      <ol>
        {question.answer_choices.map(choice => <li key={choice.id}>{choice.label}</li>)}
      </ol>
    </div>
  </QuizDialog>
}

function QuestionItem({ question, index, length, frozen, savingOrder, onMove, onAction }) {
  const correct = question.answer_choices.find(choice => choice.is_correct)
  const number = index + 1

  return <li className="question-row">
    <span className="question-number" aria-hidden="true">{number}</span>
    <div className="question-main">
      <h3>{question.prompt}</h3>
      <p>{question.answer_choices.length} choices{correct && <> · Correct answer {choiceLetter(question.answer_choices.indexOf(correct))}</>}</p>
    </div>
    <div className="question-actions">
      <button type="button" className="host-action secondary icon-action" onClick={() => onAction('preview', question)}
        aria-label={'Preview question ' + number} title={'Preview question ' + number}><Eye size={18} aria-hidden="true" /></button>
      {!frozen && <>
        <button type="button" className="host-action secondary icon-action" disabled={savingOrder} onClick={() => onAction('question', question)}
          aria-label={'Edit question ' + number} title={'Edit question ' + number}><Pencil size={17} aria-hidden="true" /></button>
        <button type="button" className="host-action secondary icon-action" onClick={() => onMove(index, -1)}
          disabled={index === 0 || savingOrder} aria-label={'Move question ' + number + ' up'} title={'Move question ' + number + ' up'}>
          <ArrowUp size={17} aria-hidden="true" />
        </button>
        <button type="button" className="host-action secondary icon-action" onClick={() => onMove(index, 1)}
          disabled={index === length - 1 || savingOrder} aria-label={'Move question ' + number + ' down'} title={'Move question ' + number + ' down'}>
          <ArrowDown size={17} aria-hidden="true" />
        </button>
        <button type="button" className="host-action secondary icon-action danger-text" disabled={savingOrder} onClick={() => onAction('deleteQuestion', question)}
          aria-label={'Delete question ' + number} title={'Delete question ' + number}><Trash2 size={17} aria-hidden="true" /></button>
      </>}
    </div>
  </li>
}

export default function QuizEditor({ quizId }) {
  const [state, setState] = useState({ status: 'loading' })
  const [attempt, setAttempt] = useState(0)
  const [dialog, setDialog] = useState(null)
  const [feedback, setFeedback] = useState(null)
  const [savingOrder, setSavingOrder] = useState(false)
  const orderPending = useRef(false)

  useEffect(() => {
    const controller = new AbortController()
    void loadQuiz(quizId, controller.signal).then(quiz => {
      if (!controller.signal.aborted) setState({ status: quiz ? 'ready' : 'missing', quiz })
    }).catch(() => {
      if (!controller.signal.aborted) setState({ status: 'error' })
    })
    return () => controller.abort()
  }, [quizId, attempt])

  function reload() {
    setState({ status: 'loading' })
    setAttempt(value => value + 1)
  }

  function open(kind, question = null) {
    setFeedback(null)
    setDialog({ kind, question })
  }

  async function move(from, delta) {
    if (orderPending.current) return
    const { quiz } = state
    const current = quiz.questions
    const next = current.slice()
    const to = from + delta
    if (to < 0 || to >= current.length) return
    next[from] = current[to]
    next[to] = current[from]

    orderPending.current = true
    setSavingOrder(true)
    setFeedback(null)
    try {
      await reorderQuestions(quiz.id, current.map(item => item.id), next.map(item => item.id))
      setState(previous => ({ ...previous, quiz: { ...previous.quiz, questions: next } }))
      setFeedback({ message: 'Question order saved.' })
    } catch (error) {
      setFeedback({ error: true, message: quizError(error, 'We couldn’t save the question order. Try again.') })
    } finally {
      setSavingOrder(false)
      orderPending.current = false
    }
  }

  const close = () => setDialog(null)
  const { quiz } = state
  return (
    <>
      <nav className="quiz-back" aria-label="Quiz navigation">
        <a href={sitePath(dashboardPath)}><ArrowLeft size={17} aria-hidden="true" /> All quizzes</a>
      </nav>
      {feedback && <div className={'quiz-feedback notice' + (feedback.error ? ' notice-error' : '')}>
        <span role={feedback.error ? 'alert' : 'status'}>{feedback.message}</span>
        {feedback.error && <button type="button" className="text-button" onClick={() => {
          setFeedback(null)
          reload()
        }}>Reload quiz</button>}
      </div>}
      {state.status === 'loading' && <Skeleton label="Loading quiz…" count={2} />}
      {state.status === 'missing' && <div className="quiz-empty">
        <h1>Quiz unavailable</h1><p>This quiz may be private or deleted.</p></div>}
      {state.status === 'error' && <div className="quiz-empty">
        <h1>Couldn’t load the quiz</h1><p role="alert">Check your connection and try again.</p>
        <button type="button" className="host-action secondary" onClick={reload}>Try again</button>
      </div>}
      {quiz && <>
        <header className="host-hero quiz-editor-header">
          <div>
            <QuizStatus frozen={quiz.frozen_at} />
            <h1>{quiz.title}</h1>
            {quiz.description && <p className="quiz-description">{quiz.description}</p>}
          </div>
          <div className="quiz-editor-actions">
            {!quiz.frozen_at && <button className="host-action secondary" type="button" disabled={savingOrder}
              onClick={() => open('details')}><Pencil size={17} aria-hidden="true" /> Edit quiz</button>}
            <button className="host-action secondary" type="button" disabled={savingOrder}
              onClick={() => open('duplicate')}><Copy size={17} aria-hidden="true" /> Duplicate quiz</button>
            {!quiz.frozen_at && <button className="host-action secondary danger-text" type="button" disabled={savingOrder}
              onClick={() => open('deleteQuiz')}><Trash2 size={17} aria-hidden="true" /> Delete quiz</button>}
          </div>
        </header>
        {quiz.frozen_at && <p className="notice quiz-lock"><LockKeyhole size={16} aria-hidden="true" />
          This quiz has session history. Duplicate it to edit a new draft.</p>}
        <section className="quiz-section" aria-labelledby="questions-heading">
          <div className="quiz-heading">
            <h2 id="questions-heading">Questions</h2>
            {!quiz.frozen_at && <button type="button" className="host-action" disabled={savingOrder}
              onClick={() => open('question')}><Plus size={18} aria-hidden="true" /> Add question</button>}
          </div>
          {quiz.questions.length ? <ol className="question-list">{quiz.questions.map((question, index) => (
            <QuestionItem key={question.id} question={question} index={index} length={quiz.questions.length}
              frozen={quiz.frozen_at} savingOrder={savingOrder} onMove={move} onAction={open} />
          ))}</ol> : <div className="quiz-empty"><h3>No questions yet</h3><p>Add a multiple-choice question to this quiz.</p></div>}
        </section>
        <QuizSessions quiz={quiz} />
      </>}
      {dialog?.kind === 'details' && <QuizDialog title="Edit quiz" action="Save changes" onClose={close}
        failure="We couldn’t save the quiz. Try again." onSubmit={async form => {
          const values = await saveQuiz(quiz.id, readQuizDetails(form))
          setState(current => ({ ...current, quiz: { ...current.quiz, ...values } }))
          setFeedback({ message: 'Quiz updated.' })
        }}><QuizDetailsFields quiz={quiz} /></QuizDialog>}
      {dialog?.kind === 'question' && <QuizDialog title={dialog.question ? 'Edit question' : 'Add question'}
        action={dialog.question ? 'Save question' : 'Add question'} onClose={close} failure="We couldn’t save the question. Try again."
        onSubmit={async form => {
          await saveQuestion(quiz.id, dialog.question?.id ?? null, readQuestion(form))
          setFeedback({ message: dialog.question ? 'Question updated.' : 'Question added.' })
          reload()
        }}><QuestionFields question={dialog.question} /></QuizDialog>}
      {dialog?.kind === 'preview' && <QuestionPreview question={dialog.question} onClose={close} />}
      {dialog?.kind === 'deleteQuestion' && <QuizDialog title="Delete question"
        intro={'Remove “' + dialog.question.prompt + '” and its choices from this draft?'} action="Delete question" danger onClose={close}
        failure="We couldn’t delete the question. Try again." onSubmit={async () => {
          await deleteQuestion(quiz.id, dialog.question.id)
          setFeedback({ message: 'Question deleted.' })
          reload()
        }} />}
      {dialog?.kind === 'deleteQuiz' && <QuizDialog title="Delete quiz"
        intro={'Permanently delete “' + quiz.title + '” and all of its questions?'} action="Delete quiz" danger onClose={close}
        failure="We couldn’t delete the quiz. Try again." onSubmit={async () => {
          await deleteQuiz(quiz.id)
          window.location.replace(sitePath(dashboardPath))
        }} />}
      {dialog?.kind === 'duplicate' && <QuizDialog title="Duplicate quiz"
        intro="The copy will include quiz details, questions, and correct answers. It will start as a new draft." action="Duplicate quiz"
        onClose={close} failure="We couldn’t duplicate the quiz. Check that each question has two to six choices and one correct answer."
        onSubmit={async () => {
          const id = await duplicateQuiz(quiz.id)
          window.location.assign(sitePath(quizPath(id)))
        }} />}
    </>
  )
}
