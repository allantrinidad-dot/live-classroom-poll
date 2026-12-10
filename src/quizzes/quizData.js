import { supabase } from '../lib/supabase.js'

const fields = 'id,title,description,updated_at,frozen_at'
const quizPrefix = '/host/quizzes/'
const quizIdFormat = /^[0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i

export const quizPath = id => quizPrefix + id
export function quizIdFromPath(path) {
  if (!path.startsWith(quizPrefix)) return null
  const id = path.slice(quizPrefix.length)
  return quizIdFormat.test(id) ? id : null
}

function unwrap({ data, error }) {
  if (error) throw error
  return data
}

export async function listQuizzes(signal) {
  return unwrap(await supabase.from('quizzes').select(fields).order('updated_at', { ascending: false })
    .order('id').abortSignal(signal))
}

export async function loadQuiz(id, signal) {
  const quiz = unwrap(await supabase.from('quizzes')
    .select(fields + ',questions(id,prompt,position,answer_choices(id,label,position,is_correct))')
    .eq('id', id).abortSignal(signal).maybeSingle())
  if (!quiz) return null

  return {
    ...quiz,
    questions: quiz.questions.sort((first, second) => first.position - second.position).map(question => ({
      ...question,
      answer_choices: question.answer_choices.sort((first, second) => first.position - second.position),
    })),
  }
}

export async function saveQuiz(id, values) {
  const table = supabase.from('quizzes')
  return unwrap(await (id ? table.update(values).eq('id', id) : table.insert(values)).select(fields).single())
}

export async function deleteQuiz(id) {
  return unwrap(await supabase.from('quizzes').delete().eq('id', id).select('id').single())
}

export async function duplicateQuiz(id) {
  return unwrap(await supabase.rpc('duplicate_host_quiz', { target_quiz: id }))
}

export async function saveQuestion(quizId, questionId, values) {
  return unwrap(await supabase.rpc('save_quiz_question', {
    target_quiz: quizId, target_question: questionId, question_prompt: values.prompt,
    choice_labels: values.labels, correct_index: values.correctIndex,
  }))
}

export async function deleteQuestion(quizId, questionId) {
  return unwrap(await supabase.rpc('delete_quiz_question', { target_quiz: quizId, target_question: questionId }))
}

export async function reorderQuestions(quizId, expected, ordered) {
  return unwrap(await supabase.rpc('reorder_quiz_questions', {
    target_quiz: quizId, expected_ids: expected, ordered_ids: ordered,
  }))
}

export function quizError(error, fallback) {
  switch (error?.code) {
    case '55000': return 'This quiz is locked because it has session history. Duplicate it to edit a new draft.'
    case '40001': return 'The question order changed in another tab. Reload the quiz and try again.'
    case '42501':
    case 'P0002':
    case 'PGRST116': return 'This item is unavailable or can no longer be changed. Reload and try again.'
    default: return fallback
  }
}
