import { useRef, useState } from 'react'
import { supabase } from '../lib/supabase.js'
import { authErrorMessage, confirmPath, forgotPath, loginPath, recoveryPath, signupPath } from './auth.js'
import { sitePath } from '../routes.js'

const screens = {
  signup: { title: 'Create a host account', intro: 'Confirm your email to finish signing up.', action: 'Create account', pending: 'Creating account…' },
  login: { title: 'Host sign in', intro: 'Sign in to your Classroom Poll account.', action: 'Sign in', pending: 'Signing in…' },
  forgot: { title: 'Reset your password', intro: 'Enter your email to request a reset link.', action: 'Send reset link', pending: 'Sending reset link…' },
  reset: { title: 'Choose a new password', intro: 'Use at least 8 characters.', action: 'Update password', pending: 'Updating password…' },
}

function PasswordField({ id, label, autoComplete, error, hint }) {
  const [visible, setVisible] = useState(false)
  const descriptions = [hint && id + '-hint', error && id + '-error'].filter(Boolean).join(' ')

  return (
    <div className="field">
      <label htmlFor={id}>{label}</label>
      <div className="password-field">
        <input
          id={id}
          name={id}
          type={visible ? 'text' : 'password'}
          autoComplete={autoComplete}
          aria-invalid={error ? true : undefined}
          aria-describedby={descriptions || undefined}
          required
        />
        <button
          className="password-toggle"
          type="button"
          onClick={() => setVisible(!visible)}
          aria-label={visible ? `Hide ${label.toLowerCase()}` : `Show ${label.toLowerCase()}`}
        >
          {visible ? 'Hide' : 'Show'}
        </button>
      </div>
      {hint && <p id={id + '-hint'} className="field-hint">{hint}</p>}
      {error && <p id={id + '-error'} className="field-error">{error}</p>}
    </div>
  )
}

function TextField({ name, label, type = 'text', autoComplete, error, maxLength, placeholder }) {
  return (
    <div className="field">
      <label htmlFor={name}>{label}</label>
      <input
        id={name}
        name={name}
        type={type}
        autoComplete={autoComplete}
        maxLength={maxLength}
        placeholder={placeholder}
        aria-invalid={error ? true : undefined}
        aria-describedby={error ? name + '-error' : undefined}
        required
      />
      {error && <p id={name + '-error'} className="field-error">{error}</p>}
    </div>
  )
}

function getErrors(form, mode, name, email, password, confirmation) {
  const errors = {}
  if (mode === 'signup' && (!name || Array.from(name).length > 80)) errors.name = 'Enter a name with 1 to 80 characters.'
  if (mode !== 'reset' && (!email || !form.elements.email.validity.valid)) {
    errors.email = 'Enter a valid email address.'
  }
  if (mode !== 'forgot' && !password) errors.password = 'Enter your password.'
  if ((mode === 'signup' || mode === 'reset') && password.length < 8) {
    errors.password = 'Use at least 8 characters.'
  }
  if (mode === 'reset' && confirmation !== password) {
    errors.confirmation = 'The passwords must match.'
  }
  return errors
}

export default function AuthForm({ mode, initialNotice = '', onRecoveryComplete, onRecoveryCancel, recoveryExpiresAt }) {
  const screen = screens[mode]
  const pending = useRef(false)
  const [busy, setBusy] = useState(false)
  const [errors, setErrors] = useState({})
  const [message, setMessage] = useState('')
  const [notice, setNotice] = useState(initialNotice)

  async function submit(event) {
    event.preventDefault()
    if (pending.current) return

    const form = event.currentTarget
    const fields = new FormData(form)
    const name = fields.get('name')?.trim() ?? ''
    const email = fields.get('email')?.trim() ?? ''
    const password = fields.get('password') ?? ''
    const confirmation = fields.get('confirmation') ?? ''
    const nextErrors = getErrors(form, mode, name, email, password, confirmation)
    setErrors(nextErrors)
    setMessage('')
    setNotice('')

    const firstError = Object.keys(nextErrors)[0]
    if (firstError) {
      form.elements.namedItem(firstError).focus()
      return
    }

    pending.current = true
    setBusy(true)
    try {
      if (mode === 'signup') {
        const { data, error } = await supabase.auth.signUp({
          email,
          password,
          options: {
            data: { display_name: name },
            emailRedirectTo: new URL(sitePath(confirmPath), window.location.origin).href,
          },
        })
        if (error) throw error
        if (!data.session) {
          form.reset()
          setNotice('Check your email for a confirmation link. Open it in this browser to finish signing up.')
        }
      } else if (mode === 'login') {
        const { error } = await supabase.auth.signInWithPassword({ email, password })
        if (error) throw error
      } else if (mode === 'forgot') {
        const { error } = await supabase.auth.resetPasswordForEmail(email, {
          redirectTo: new URL(sitePath(recoveryPath), window.location.origin).href,
        })
        if (error && error.code !== 'email_address_not_authorized' && error.code !== 'user_not_found') throw error
        setNotice('If an account exists for this email, look for a reset link and open it in this browser.')
      } else {
        if (!recoveryExpiresAt || recoveryExpiresAt <= Date.now()) {
          setMessage('This recovery session expired. Sign out and request a new link.')
          return
        }
        const { error } = await supabase.auth.updateUser({ password })
        if (error) throw error
        form.reset()
        await onRecoveryComplete()
      }
    } catch (error) {
      setMessage(authErrorMessage(error))
    } finally {
      pending.current = false
      setBusy(false)
    }
  }

  return (
    <div className="auth-card">
      <h1>{screen.title}</h1>
      <p className="intro">{screen.intro}</p>
      {notice && <p className="notice" role="status">{notice}</p>}
      {message && <p className="notice notice-error" role="alert">{message}</p>}
      <form noValidate onSubmit={submit} aria-busy={busy}>
        <fieldset disabled={busy}>
          {mode === 'signup' && <TextField name="name" label="Full name" autoComplete="name" maxLength={80} placeholder="Your name" error={errors.name} />}
          {mode !== 'reset' && <TextField name="email" label="Email address" type="email" autoComplete="email" placeholder="you@example.com" error={errors.email} />}
          {mode !== 'forgot' && (
            <PasswordField
              id="password"
              label={mode === 'reset' ? 'New password' : 'Password'}
              autoComplete={mode === 'login' ? 'current-password' : 'new-password'}
              hint={mode === 'signup' ? 'Use at least 8 characters.' : undefined}
              error={errors.password}
            />
          )}
          {mode === 'reset' && <PasswordField id="confirmation" label="Confirm new password" autoComplete="new-password" error={errors.confirmation} />}
          {mode === 'login' && <a className="forgot-link" href={sitePath(forgotPath)}>Forgot password?</a>}
          <button className="primary-button" type="submit">{busy ? screen.pending : screen.action}</button>
        </fieldset>
      </form>
      <div className="auth-footer">
        {mode === 'signup' && <>Already have an account? <a href={sitePath(loginPath)}>Sign in</a></>}
        {mode === 'login' && <>New here? <a href={sitePath(signupPath)}>Create an account</a></>}
        {mode === 'forgot' && <a href={sitePath(loginPath)}>Back to sign in</a>}
        {mode === 'reset' && <button className="text-button" type="button" disabled={busy} onClick={onRecoveryCancel}>Cancel and sign out</button>}
      </div>
    </div>
  )
}
