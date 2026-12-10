import { useEffect, useRef, useState } from 'react'
import Skeleton from '../ui/Skeleton.jsx'
import AuthForm from './AuthForm.jsx'
import { confirmPath, dashboardPath, exchangeEmailLink, forgotPath, loginPath, recoveryFor, recoveryPath, signOut, signupPath } from './auth.js'
import { sitePath } from '../routes.js'

export function Redirect({ to }) {
  const target = useRef(null)
  useEffect(() => {
    if (target.current === to) return
    target.current = to
    window.location.replace(sitePath(to))
  }, [to])

  return <Skeleton label="Redirecting…" />
}

export default function EmailCallback({ path, auth }) {
  const [status, setStatus] = useState({ pending: true, result: null })
  const [message, setMessage] = useState('')
  const [updated, setUpdated] = useState(false)
  const [busy, setBusy] = useState(false)
  const recovery = recoveryFor(auth.user?.id)

  useEffect(() => {
    let active = true
    void exchangeEmailLink(path).then(result => {
      if (active) setStatus({ pending: false, result })
    })
    return () => { active = false }
  }, [path])

  async function endRecovery(passwordUpdated) {
    setBusy(true)
    setMessage('')
    if (passwordUpdated) setUpdated(true)
    try {
      await signOut(passwordUpdated ? 'global' : 'local')
      window.location.replace(sitePath(passwordUpdated ? loginPath + '?password=updated' : forgotPath))
    } catch {
      setMessage('We couldn’t sign you out. Try again.')
      setBusy(false)
    }
  }

  if (status.pending || auth.status === 'loading') return <Skeleton label="Checking your link…" />
  if (path === confirmPath && status.result?.confirmed && auth.status === 'verified') {
    return <Redirect to={dashboardPath + '?email=confirmed'} />
  }
  if (auth.status === 'unavailable') {
    return <div className="auth-card">
      <h1>Couldn’t verify your session</h1>
      <p className="intro" role="alert">Check your connection and try again.</p>
      <button className="primary-button" type="button" onClick={auth.retry}>Try again</button>
    </div>
  }

  if (updated) {
    return <div className="auth-card">
      <h1>Password updated</h1>
      <p className="intro">Sign out to finish recovery, then sign in with the new password.</p>
      {message && <p className="notice notice-error" role="alert">{message}</p>}
      <button className="primary-button" type="button" disabled={busy} onClick={() => endRecovery(true)}>
        {busy ? 'Signing out…' : 'Sign out'}
      </button>
    </div>
  }
  if (path === recoveryPath && !status.result?.invalid && recovery?.expiresAt > Date.now()) {
    return (
      <div className="callback-panel">
        {message && <p className="notice notice-error" role="alert">{message}</p>}
        <AuthForm mode="reset" recoveryExpiresAt={recovery.expiresAt}
          onRecoveryComplete={() => endRecovery(true)} onRecoveryCancel={() => endRecovery(false)} />
      </div>
    )
  }

  return (
    <div className="auth-card">
      <h1>This link is unavailable</h1>
      <p className="intro">It may have expired or opened in a different browser. Request a new link and open it in the same browser.</p>
      {message && <p className="notice notice-error" role="alert">{message}</p>}
      {recovery
        ? <button className="primary-button" type="button" disabled={busy} onClick={() => endRecovery(false)}>
          {busy ? 'Signing out…' : 'Sign out and request a reset link'}
        </button>
        : <a className="primary-button" href={sitePath(path === recoveryPath ? forgotPath : signupPath)}>
          {path === recoveryPath ? 'Request a reset link' : 'Back to sign up'}
        </a>}
      <div className="auth-footer"><a href={sitePath(loginPath)}>Back to sign in</a></div>
    </div>
  )
}
