import { useEffect, useState } from 'react'
import { supabase } from '../lib/supabase.js'
import { clearRecovery, markRecovery, verifiedHost } from './auth.js'

export default function useAuthSession() {
  const [attempt, setAttempt] = useState(0)
  const [state, setState] = useState({ status: supabase ? 'loading' : 'unconfigured' })

  useEffect(() => {
    if (!supabase) return

    let active = true
    let revision = 0
    const { data: { subscription } } = supabase.auth.onAuthStateChange((event, session) => {
      const current = ++revision
      if (event === 'SIGNED_OUT') clearRecovery()
      if (!session) {
        setState({ status: 'signed-out' })
        return
      }
      if (event === 'PASSWORD_RECOVERY' && verifiedHost(session.user)) markRecovery(session.user.id)
      if (session.user.is_anonymous) {
        setState({ status: 'student' })
        return
      }

      // A refresh for the same account should not unmount an open editor or projector.
      setState(previous => previous.status === 'verified' && previous.user.id === session.user.id
        ? previous : { status: 'loading' })
      // Verify after the callback returns so getUser does not reenter the auth lock.
      window.setTimeout(async () => {
        if (!active || revision !== current) return
        let next = { status: 'unavailable' }
        try {
          const { data: { user }, error } = await supabase.auth.getUser()
          if (!error) {
            next = user?.id === session.user.id && verifiedHost(user)
              ? { status: 'verified', user }
              : { status: 'unverified' }
          }
        } catch {
          // An unavailable verification response never grants access.
        }
        if (active && revision === current) setState(next)
      }, 0)
    })

    return () => {
      active = false
      subscription.unsubscribe()
    }
  }, [attempt])

  return { ...state, retry: () => {
    setState({ status: 'loading' })
    setAttempt(value => value + 1)
  } }
}
