import { useEffect, useRef, useState } from 'react'
import { Check, Send } from 'lucide-react'
import { castVote } from './voteData.js'

function VoteReceipt() {
  const heading = useRef(null)
  useEffect(() => heading.current?.focus(), [])

  return <div className="vote-receipt">
    <span className="student-status-icon"><Check size={25} aria-hidden="true" /></span>
    <h1 ref={heading} tabIndex={-1}>Vote recorded</h1>
    <p className="intro">Wait for your host to open the next question.</p>
  </div>
}

export default function StudentBallot({ client, sessionId, poll, reload, paused }) {
  const { question } = poll
  const [choiceId, setChoiceId] = useState('')
  const [busy, setBusy] = useState(false)
  const [message, setMessage] = useState('')
  const [submitted, setSubmitted] = useState(false)
  const [closed, setClosed] = useState(false)
  const inFlight = useRef(false)
  const firstChoice = useRef(null)
  const heading = useRef(null)
  useEffect(() => heading.current?.focus(), [])

  async function submit(event) {
    event.preventDefault()
    if (inFlight.current || submitted || poll.has_voted || closed || paused) return
    if (!question.choices.some(choice => choice.id === choiceId)) {
      setMessage('Select an answer before submitting.')
      firstChoice.current?.focus()
      return
    }

    inFlight.current = true
    setBusy(true)
    setMessage('')
    try {
      await castVote(client, sessionId, question.id, choiceId)
      setSubmitted(true)
    } catch (error) {
      switch (error?.code) {
        case '23505':
          setSubmitted(true)
          break
        case '55000':
          setClosed(true)
          setMessage('This question is closed. Check for the next question.')
          void reload()
          break
        case '42501':
          setClosed(true)
          setMessage('Your student session couldn’t be verified.')
          void reload()
          break
        case '22023':
          setMessage('That answer choice is unavailable. The current question will be checked again.')
          void reload()
          break
        default:
          setMessage('We couldn’t confirm your vote. Check your connection and try again.')
          // A lost response can follow a successful write. Recheck before inviting a retry.
          await reload()
      }
    } finally {
      inFlight.current = false
      setBusy(false)
    }
  }

  if (submitted || poll.has_voted) return <VoteReceipt />

  return <>
    <h1 ref={heading} tabIndex={-1}>Cast your vote</h1>
    <form className="student-ballot" noValidate onSubmit={submit} aria-busy={busy}>
      <fieldset disabled={busy || closed || paused} aria-describedby="vote-instructions">
        <legend>{question.prompt}</legend>
        <p id="vote-instructions">Choose one answer and submit it.</p>
        <div className="vote-options">
          {question.choices.map((choice, index) => (
            <label className="vote-option" key={choice.id}>
              <input ref={index === 0 ? firstChoice : undefined} type="radio" name="poll-answer"
                value={choice.id} checked={choiceId === choice.id} onChange={() => {
                  setChoiceId(choice.id)
                  setMessage('')
                }} />
              <span aria-hidden="true" className="vote-option-letter">{String.fromCharCode(65 + index)}</span>
              <span>{choice.label}</span>
            </label>
          ))}
        </div>
        <button type="submit" className="primary-button vote-submit">
          {busy ? 'Submitting…' : <><Send size={16} aria-hidden="true" /> Submit vote</>}
        </button>
      </fieldset>
      {message && <p className="notice notice-error vote-error" role="alert">{message}</p>}
    </form>
  </>
}
