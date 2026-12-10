import AuthForm from './AuthForm.jsx'
import AuthLayout from './AuthLayout.jsx'
import EmailCallback, { Redirect } from './EmailCallback.jsx'
import { HostDashboard, HostSignOut } from './HostAccount.jsx'
import useAuthSession from './useAuthSession.js'
import { confirmPath, dashboardPath, forgotPath, loginPath, logoutPath, recoveryFor, recoveryPath, signupPath } from './auth.js'
import { historyPath, sitePath } from '../routes.js'
import Skeleton from '../ui/Skeleton.jsx'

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

export default function HostRoutes({ path, quizId, sessionId, resultsId }) {
  const auth = useAuthSession()
  const mode = publicForms.get(path)
  const dashboard = path === '/host' || path === dashboardPath
  const history = path === historyPath
  let content

  if (auth.status === 'unconfigured') {
    content = <div className="auth-card"><h1>Host sign-in is unavailable</h1>
      <p className="intro">Configure the Classroom Poll Supabase connection to continue.</p>
      <a href={sitePath('/')}>Back to Classroom Poll</a></div>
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
