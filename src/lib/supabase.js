import { createClient } from '@supabase/supabase-js'

const config = __POLL_SUPABASE_CONFIG__

export const supabase = config ? createClient(config.url, config.publishableKey, {
  auth: {
    storageKey: 'classroom-poll-host-auth',
    flowType: 'pkce',
    detectSessionInUrl: false,
    persistSession: true,
    autoRefreshToken: true,
  },
}) : null
