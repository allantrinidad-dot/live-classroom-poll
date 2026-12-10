import { lazy, Suspense } from 'react'
import Landing from './Landing.jsx'
import AuthForm from './auth/AuthForm.jsx'
import AuthLayout from './auth/AuthLayout.jsx'
import EmailCallback, { Redirect } from './auth/EmailCallback.jsx'
import { HostDashboard, HostSignOut } from './auth/HostAccount.jsx'
import useAuthSession from './auth/useAuthSession.js'
import { confirmPath, dashboardPath, forgotPath, loginPath, logoutPath, recoveryFor, recoveryPath, signupPath } from './auth/auth.js'
import Skeleton from './ui/Skeleton.jsx'
import { quizIdFromPath } from './quizzes/quizData.js'
import { joinPath, lobbyIdFromPath } from './sessions/sessionData.js'
import { historyPath, resultsIdFromPath } from './results/resultsData.js'
import './sessions/sessions.css'

const StudentJoin = lazy(() => import('./sessions/StudentPages.jsx').then(module => ({ default: module.StudentJoin })))
const StudentLobby = lazy(() => import('./sessions/StudentPages.jsx').then(module => ({ default: module.StudentLobby })))

const protectedPaths = new Set(['/host', dashboardPath, historyPath, logoutPath])
const publicForms = new Map([[loginPath, 'login'], [signupPath, 'signup'], [forgotPath, 'forgot']])

function signInNotice(status) {
  const query = new URLSearchParams(window.location.search)
  if (status === 'student' || query.get('required') === 'host') {
    return 'Sign in with a confirmed host account to open the dashboard.'
  }
  if (status === 'unverified') return 'Confirm your host email before opening the dashboard.'
  if (query.get('password') === 'updated') return 'Password updated. Sign in with your new password.'
  if (query.has('signed-out')) return 'You’re signed out.'
  return ''
}

function HostRoutes({ path, quizId, sessionId, resultsId }) {
  const auth = useAuthSession()
  const mode = publicForms.get(path)
  const dashboard = path === '/host' || path === dashboardPath
  const history = path === historyPath
  let content

  if (auth.status === 'unconfigured') {
    content = <div className="auth-card"><h1>Host sign-in is unavailable</h1>
      <p className="intro">Configure the Classroom Poll Supabase connection to continue.</p>
      <a href="/">Back to Classroom Poll</a></div>
  } else if (path === confirmPath || path === recoveryPath) {
    content = <EmailCallback path={path} auth={auth} />
  } else if (auth.status === 'loading') {
    content = <Skeleton label="Checking your session…" />
  } else if (auth.status === 'unavailable') {
    content = <div className="auth-card"><h1>Couldn’t verify your session</h1>
      <p className="intro" role="alert">Check your connection and try again.</p>
      <button className="primary-button" type="button" onClick={auth.retry}>Try again</button></div>
  } else if (auth.status === 'verified' && recoveryFor(auth.user.id)) {
    content = <Redirect to={recoveryPath} />
  } else if (auth.status === 'verified' && (dashboard || quizId || sessionId || resultsId || history)) {
    return <HostDashboard key={auth.user.id} user={auth.user} quizId={quizId} sessionId={sessionId} resultsId={resultsId} history={history} />
  } else if (auth.status === 'verified' && path === logoutPath) {
    content = <HostSignOut />
  } else if (auth.status === 'verified') {
    content = <Redirect to={dashboardPath} />
  } else if (!mode) {
    const notice = path === logoutPath && auth.status === 'signed-out' ? '?signed-out=1' : '?required=host'
    content = <Redirect to={loginPath + notice} />
  } else {
    content = <AuthForm mode={mode} initialNotice={mode === 'login' ? signInNotice(auth.status) : ''} />
  }

  return <AuthLayout>{content}</AuthLayout>
}

export default function App() {
  const path = window.location.pathname.replace(/\/+$/, '') || '/'
  if (path === '/') return <Landing />
  const studentId = lobbyIdFromPath(path, 'student')
  if (path === joinPath || studentId) {
    return <Suspense fallback={<AuthLayout><Skeleton label="Loading student page…" /></AuthLayout>}>
      {studentId ? <StudentLobby sessionId={studentId} /> : <StudentJoin />}
    </Suspense>
  }

  const quizId = quizIdFromPath(path)
  const sessionId = lobbyIdFromPath(path, 'host')
  const resultsId = resultsIdFromPath(path)
  if (protectedPaths.has(path) || quizId || sessionId || resultsId || publicForms.has(path) || path === confirmPath || path === recoveryPath) {
    return <HostRoutes path={path} quizId={quizId} sessionId={sessionId} resultsId={resultsId} />
  }
  return <AuthLayout><div className="auth-card"><h1>Page unavailable</h1>
    <p className="intro">Check the address or return to Classroom Poll.</p><a href="/">Back to Classroom Poll</a>
  </div></AuthLayout>
}
