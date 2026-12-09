import { supabase } from '../lib/supabase.js'

export const loginPath = '/host/sign-in'
export const signupPath = '/host/sign-up'
export const forgotPath = '/host/forgot-password'
export const dashboardPath = '/host/dashboard'
export const logoutPath = '/host/sign-out'
export const confirmPath = '/auth/confirm'
export const recoveryPath = '/auth/recover'

const recoveryKey = 'classroom-poll-host-recovery'
const recoveryLifetime = 15 * 60 * 1000
let recoveryInMemory
let callbackResult

export function verifiedHost(user) {
  return Boolean(user?.email_confirmed_at && !user.is_anonymous)
}

export function authErrorMessage(error) {
  switch (error?.code) {
    case 'invalid_credentials': return 'The email or password is incorrect.'
    case 'email_not_confirmed': return 'Confirm your email before signing in.'
    case 'over_email_send_rate_limit':
    case 'over_request_rate_limit': return 'Too many attempts. Wait a little and try again.'
    case 'weak_password': return 'Choose a stronger password with a mix of characters.'
    case 'same_password': return 'Choose a password different from your current one.'
    case 'email_address_not_authorized': return 'Email delivery is unavailable for this address on this project.'
    case 'user_already_exists': return 'If you already have an account, sign in or reset your password.'
    case 'signup_disabled': return 'New host registration is currently unavailable.'
    default: return 'We couldn’t complete your request. Please try again.'
  }
}

export function recoveryFor(userId) {
  if (!userId) return null
  let recovery = recoveryInMemory
  try {
    recovery = JSON.parse(localStorage.getItem(recoveryKey))
  } catch {
    // The in-memory marker still applies when browser storage is unavailable.
  }
  return recovery?.userId === userId ? recovery : null
}

export function markRecovery(userId) {
  recoveryInMemory = { userId, expiresAt: Date.now() + recoveryLifetime }
  try {
    localStorage.setItem(recoveryKey, JSON.stringify(recoveryInMemory))
  } catch {
    // An in-memory session can still recover in this tab.
  }
}

export function clearRecovery() {
  recoveryInMemory = null
  try {
    localStorage.removeItem(recoveryKey)
  } catch {
    // Storage is optional for the current tab.
  }
}

export async function signOut(scope = 'local') {
  const { error } = await supabase.auth.signOut({ scope })
  if (error) throw error
  clearRecovery()
}

export function exchangeEmailLink(path) {
  if (callbackResult) return callbackResult

  callbackResult = (async () => {
    const url = new URL(window.location.href)
    const code = url.searchParams.get('code')

    try {
      if (!code) return url.search || url.hash ? { invalid: true } : null

      const { data, error } = await supabase.auth.exchangeCodeForSession(code)
      if (error || !data.session) return { invalid: true }
      const recovering = data.redirectType === 'recovery'
      if (!verifiedHost(data.user) || recovering !== (path === recoveryPath)) {
        await signOut()
        return { invalid: true }
      }

      if (recovering) markRecovery(data.user.id)
      return { confirmed: !recovering }
    } catch {
      return { invalid: true }
    } finally {
      if (url.search || url.hash) window.history.replaceState(null, '', url.pathname)
    }
  })()

  return callbackResult
}
