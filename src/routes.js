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

const base = import.meta.env?.BASE_URL ?? '/'
const dynamicRoutes = [
  { path: '/host/quizzes', read: quizIdFromPath, original: quizPath },
  { path: '/host/sessions', read: path => lobbyIdFromPath(path, 'host'), original: hostLobbyPath },
  { path: '/host/results', read: resultsIdFromPath, original: resultsPath },
  { path: '/student/sessions', read: path => lobbyIdFromPath(path, 'student'), original: studentLobbyPath },
]

export const pagesEntries = [
  '/host', loginPath, signupPath, forgotPath, dashboardPath, logoutPath, historyPath,
  confirmPath, recoveryPath, joinPath, ...dynamicRoutes.map(route => route.path),
]

export function sitePath(path) {
  if (base === '/' || path === '/') return base === '/' ? path : base
  const [, pathname, suffix] = /^([^?#]*)(.*)$/.exec(path)
  for (const route of dynamicRoutes) {
    const id = route.read(pathname)
    if (id) return base + route.path.slice(1) + '/?id=' + encodeURIComponent(id)
  }
  return base + pathname.slice(1).replace(/\/+$/, '') + '/' + suffix
}

export function appPath(location = window.location) {
  const prefix = base.slice(0, -1)
  const path = (prefix && location.pathname.startsWith(prefix + '/') ? location.pathname.slice(prefix.length)
    : location.pathname === prefix ? '/' : location.pathname).replace(/\/+$/, '') || '/'
  const route = prefix && dynamicRoutes.find(item => item.path === path)
  if (!route) return path

  const id = new URLSearchParams(location.search).get('id')
  if (!id) return path
  const original = route.original(id)
  return route.read(original) ? original : path
}
