import { useEffect, useState } from 'react'
import { supabase } from '../lib/supabase.js'

export default function useAuthSession() {
  const [status, setStatus] = useState(supabase ? 'loading' : 'unconfigured')

  useEffect(() => {
    if (!supabase) return

    let active = true
    let revision = 0
    const { data: { subscription } } = supabase.auth.onAuthStateChange((_event, session) => {
      const current = ++revision
      if (!session) {
        setStatus('signed-out')
        return
      }

      setStatus('loading')
      // Verify outside the auth event callback to avoid reentering the auth lock.
      window.setTimeout(async () => {
        if (!active || revision !== current) return
        let next = 'unavailable'
        try {
          const { data: { user }, error } = await supabase.auth.getUser()
          if (!error) {
            next = user?.id === session.user.id && user.email_confirmed_at && !user.is_anonymous
              ? 'verified'
              : 'unverified'
          }
        } catch {
          // Keep the unavailable state when verification fails.
        }
        if (active && revision === current) setStatus(next)
      }, 0)
    })

    return () => {
      active = false
      subscription.unsubscribe()
    }
  }, [])

  return status
}
