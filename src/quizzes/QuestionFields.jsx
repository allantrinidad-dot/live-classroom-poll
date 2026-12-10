import { useState } from 'react'
import { Plus, X } from 'lucide-react'

export const choiceLetter = index => 'ABCDEF'[index] ?? String(index + 1)

export default function QuestionFields({ question }) {
  const [choices, setChoices] = useState(() => {
    const existing = question?.answer_choices ?? []
    const initial = existing.map(choice => ({ key: choice.id, label: choice.label }))
    while (initial.length < 2) initial.push({ key: crypto.randomUUID(), label: '' })
    return initial
  })
  const [correctKey, setCorrectKey] = useState(() => question?.answer_choices.find(choice => choice.is_correct)?.id ?? '')

  return <>
    <div className="field">
      <label htmlFor="question-prompt">Question</label>
      <textarea id="question-prompt" name="prompt" defaultValue={question?.prompt} maxLength={500} rows={3} autoFocus required />
    </div>
    <fieldset className="choice-fields" aria-describedby="choice-help">
      <legend>Answer choices</legend>
      <p id="choice-help">Add two to six different choices and mark one as correct.</p>
      {choices.map(({ key, label }, index) => (
        <div className="choice-row" key={key}>
          <div className="field">
            <label htmlFor={'choice-' + key}>Choice {choiceLetter(index)}</label>
            <input id={'choice-' + key} type="text" name="choice" maxLength={240} value={label} required
              onChange={event => {
                const value = event.target.value
                setChoices(current => current.map(item => item.key === key ? { ...item, label: value } : item))
              }} />
          </div>
          <label className="correct-choice">
            <input type="radio" name="correct" value={index} checked={correctKey === key} required
              aria-label={'Mark choice ' + choiceLetter(index) + ' correct'} onChange={() => setCorrectKey(key)} />
            Correct
          </label>
          {choices.length > 2 && <button className="host-action secondary icon-action" type="button"
            aria-label={'Remove choice ' + choiceLetter(index)} onClick={() => {
              if (correctKey === key) setCorrectKey('')
              setChoices(current => current.filter(item => item.key !== key))
            }}><X size={18} aria-hidden="true" /></button>}
        </div>
      ))}
      {choices.length < 6 && <button className="host-action secondary add-choice" type="button"
        onClick={() => setChoices(current => [...current, { key: crypto.randomUUID(), label: '' }])}>
        <Plus size={17} aria-hidden="true" /> Add choice
      </button>}
    </fieldset>
  </>
}

export function readQuestion(form) {
  const prompt = form.get('prompt').trim()
  const labels = form.getAll('choice').map(label => label.trim())
  const correct = form.get('correct')
  if (!prompt) throw { validation: 'Enter a question.' }
  if (labels.some(label => !label)) throw { validation: 'Enter text for every answer choice.' }
  if (new Set(labels.map(label => label.toLowerCase())).size !== labels.length) {
    throw { validation: 'Answer choices must be different.' }
  }
  if (correct === null) throw { validation: 'Select a correct answer.' }
  return { prompt, labels, correctIndex: Number(correct) }
}
