import { getStudentClient, supabase } from '../lib/supabase.js'

export const joinPath = '/join'
export const joinCodePattern = /^[2-9A-HJ-NP-Z]{6}$/
export const hostLobbyPath = id => '/host/sessions/' + id
export const studentLobbyPath = id => '/student/sessions/' + id

export function lobbyIdFromPath(path, audience) {
  const prefix = '/' + audience + '/sessions/'
  const id = path.slice(prefix.length)
  return path.startsWith(prefix) && /^[0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i.test(id)
    ? id.toLowerCase()
    : null
}

export function sessionState(session) {
  if (session.status === 'closed') return 'Closed'
  if (Date.parse(session.expires_at) <= Date.now()) return 'Expired'
  return session.opened_at ? 'Started' : 'Waiting'
}

export const finished = session => ['Closed', 'Expired'].includes(sessionState(session))

function unwrap({ data, error }) {
  if (error) throw error
  return data
}

export async function listSessions(quizId, signal) {
  return unwrap(await supabase.from('sessions').select('id,status,created_at,opened_at,expires_at')
    .eq('quiz_id', quizId).order('created_at', { ascending: false }).order('id').abortSignal(signal))
}

export async function launchSession(quizId) {
  return unwrap(await supabase.rpc('start_poll_session', { target_quiz: quizId }))
}

export async function beginSession(id) {
  return unwrap(await supabase.rpc('begin_poll_session', { target_session: id }))
}

export async function closeSession(id) {
  return unwrap(await supabase.rpc('close_poll_session', { target_session: id }))
}

export async function openFirstQuestion(sessionId, quizId) {
  const question = unwrap(await supabase.from('questions').select('id').eq('quiz_id', quizId)
    .order('position').limit(1).maybeSingle())
  if (!question) throw new Error('No question is available.')
  return unwrap(await supabase.rpc('set_poll_question', { target_session: sessionId, target_question: question.id }))
}

let pendingIdentity
async function studentIdentity(client) {
  const { session } = unwrap(await client.auth.getSession())
  if (session?.user.is_anonymous) return
  if (session) throw new Error('The student browser session is unavailable.')
  const identity = unwrap(await client.auth.signInAnonymously())
  if (!identity.user?.is_anonymous) throw new Error('The student browser session is unavailable.')
}

function ensureStudentIdentity(client) {
  if (!pendingIdentity) {
    const identity = navigator.locks
      ? navigator.locks.request('classroom-poll-student-identity', () => studentIdentity(client))
      : studentIdentity(client)
    pendingIdentity = identity.finally(() => { pendingIdentity = undefined })
  }
  return pendingIdentity
}

export async function joinSession(code, nickname) {
  const client = getStudentClient()
  await ensureStudentIdentity(client)
  return unwrap(await client.rpc('join_poll_session', { code, student_nickname: nickname }))
}

export function sessionError(error, fallback) {
  switch (error?.code) {
    case '22023': return 'Add at least one complete question before launching a session.'
    case '42501': return 'This session is unavailable to your account.'
    case '55000': return 'This session is closed or expired. Reload the lobby for its current status.'
    default: return fallback
  }
}
