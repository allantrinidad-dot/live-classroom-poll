export const loginPath = '/host/sign-in'
export const signupPath = '/host/sign-up'
export const forgotPath = '/host/forgot-password'
export const dashboardPath = '/host/dashboard'
export const logoutPath = '/host/sign-out'
export const confirmPath = '/auth/confirm'
export const recoveryPath = '/auth/recover'

export const joinPath = '/join'
export const hostLobbyPath = id => '/host/sessions/' + id
export const studentLobbyPath = id => '/student/sessions/' + id

export function lobbyIdFromPath(path, audience) {
  const prefix = '/' + audience + '/sessions/'
  const id = path.slice(prefix.length)
  return path.startsWith(prefix) && /^[0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i.test(id)
    ? id.toLowerCase()
    : null
}

const quizPrefix = '/host/quizzes/'
const quizIdFormat = /^[0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i

export const quizPath = id => quizPrefix + id
export function quizIdFromPath(path) {
  if (!path.startsWith(quizPrefix)) return null
  const id = path.slice(quizPrefix.length)
  return quizIdFormat.test(id) ? id : null
}

export const historyPath = '/host/history'
export const resultsPath = id => hostLobbyPath(id) + '/results'
export const resultsIdFromPath = path => path.endsWith('/results') ? lobbyIdFromPath(path.slice(0, -8), 'host') : null
