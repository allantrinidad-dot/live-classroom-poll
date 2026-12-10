import { lazy, Suspense } from 'react'
import Landing from './Landing.jsx'
import AuthLayout from './auth/AuthLayout.jsx'
import Skeleton from './ui/Skeleton.jsx'
import {
  confirmPath, dashboardPath, forgotPath, historyPath, joinPath, lobbyIdFromPath,
  loginPath, logoutPath, quizIdFromPath, recoveryPath, resultsIdFromPath, signupPath,
} from './routes.js'

const HostRoutes = lazy(() => import('./auth/HostRoutes.jsx'))
const StudentJoin = lazy(() => import('./sessions/StudentPages.jsx').then(module => ({ default: module.StudentJoin })))
const StudentLobby = lazy(() => import('./sessions/StudentPages.jsx').then(module => ({ default: module.StudentLobby })))

const protectedPaths = new Set(['/host', dashboardPath, historyPath, logoutPath])
const authPaths = new Set([loginPath, signupPath, forgotPath, confirmPath, recoveryPath])

export default function App() {
  const path = window.location.pathname.replace(/\/+$/, '') || '/'
  if (path === '/') return <Landing />
  const studentId = lobbyIdFromPath(path, 'student')
  if (path === joinPath || studentId) {
    return <Suspense fallback={<AuthLayout variant="student"><Skeleton label="Loading student page…" /></AuthLayout>}>
      {studentId ? <StudentLobby sessionId={studentId} /> : <StudentJoin />}
    </Suspense>
  }

  const quizId = quizIdFromPath(path)
  const sessionId = lobbyIdFromPath(path, 'host')
  const resultsId = resultsIdFromPath(path)
  if (protectedPaths.has(path) || quizId || sessionId || resultsId || authPaths.has(path)) {
    return <Suspense fallback={<AuthLayout><Skeleton label="Loading host page…" /></AuthLayout>}>
      <HostRoutes path={path} quizId={quizId} sessionId={sessionId} resultsId={resultsId} />
    </Suspense>
  }
  return <AuthLayout><div className="auth-card"><h1>Page unavailable</h1>
    <p className="intro">Check the address or return to Classroom Poll.</p><a href="/">Back to Classroom Poll</a>
  </div></AuthLayout>
}
