import { createClient } from '@supabase/supabase-js'

const config = __POLL_SUPABASE_CONFIG__

function clientFor(storageKey) {
  return config ? createClient(config.url, config.publishableKey, {
    auth: {
      storageKey,
      flowType: 'pkce',
      detectSessionInUrl: false,
      persistSession: true,
      autoRefreshToken: true,
    },
  }) : null
}

export const supabase = clientFor('classroom-poll-host-auth')
let studentClient

export function getStudentClient() {
  studentClient ??= clientFor('classroom-poll-student-auth')
  return studentClient
}
