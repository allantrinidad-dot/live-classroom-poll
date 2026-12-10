import { useEffect, useRef, useState } from 'react'
import { quizError } from './quizData.js'

export default function QuizDialog({ title, intro, action, danger, children, onClose, onSubmit, failure }) {
  const dialog = useRef(null)
  const pending = useRef(false)
  const [state, setState] = useState({ busy: false, error: '' })

  useEffect(() => {
    const element = dialog.current
    element.showModal()
    return () => element.close()
  }, [])

  async function submit(event) {
    event.preventDefault()
    if (pending.current || !onSubmit) return

    const inputs = new FormData(event.currentTarget)
    pending.current = true
    setState({ busy: true, error: '' })
    try {
      await onSubmit(inputs)
      onClose()
    } catch (error) {
      setState({ busy: false, error: error?.validation || quizError(error, failure) })
      pending.current = false
    }
  }

  return (
    <dialog ref={dialog} className="quiz-dialog" aria-labelledby="quiz-dialog-title"
      aria-describedby={intro ? 'quiz-dialog-intro' : undefined} onCancel={event => {
        event.preventDefault()
        if (!pending.current) onClose()
      }}>
      <h2 id="quiz-dialog-title">{title}</h2>
      {intro && <p id="quiz-dialog-intro" className="quiz-dialog-intro">{intro}</p>}
      <form onSubmit={submit} aria-busy={state.busy}>
        <fieldset disabled={state.busy}>
          {children}
          {state.error && <p className="notice notice-error" role="alert">{state.error}</p>}
          <div className="quiz-dialog-actions">
            <button className="host-action secondary" type="button" onClick={onClose} autoFocus={!children || undefined}>
              {onSubmit ? 'Cancel' : 'Close'}
            </button>
            {onSubmit && <button className={'host-action' + (danger ? ' destructive' : '')} type="submit">
              {state.busy ? 'Saving…' : action}
            </button>}
          </div>
        </fieldset>
      </form>
    </dialog>
  )
}

export function QuizDetailsFields({ quiz }) {
  return <>
    <div className="field">
      <label htmlFor="quiz-title">Title</label>
      <input id="quiz-title" name="title" defaultValue={quiz?.title} maxLength={160} autoFocus required />
    </div>
    <div className="field">
      <label htmlFor="quiz-description">Description <span className="optional">(optional)</span></label>
      <textarea id="quiz-description" name="description" defaultValue={quiz?.description} maxLength={2000} rows={4} />
    </div>
  </>
}

export function readQuizDetails(form) {
  const title = form.get('title').trim()
  if (!title) throw { validation: 'Enter a quiz title.' }
  return { title, description: form.get('description').trim() }
}
