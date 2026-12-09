import { createClient } from '@supabase/supabase-js'

const url = import.meta.env.VITE_SUPABASE_URL?.trim()
const publishableKey = import.meta.env.VITE_SUPABASE_PUBLISHABLE_KEY?.trim()

const isConfigured =
  URL.canParse(url) &&
  url.startsWith('https://') &&
  url !== 'https://your-project-ref.supabase.co' &&
  publishableKey?.startsWith('sb_publishable_') &&
  publishableKey !== 'sb_publishable_your_key'

export const supabase = isConfigured ? createClient(url, publishableKey, {
  auth: {
    storageKey: 'classroom-poll-auth',
    flowType: 'pkce',
    detectSessionInUrl: false,
    persistSession: true,
    autoRefreshToken: true,
  },
}) : null
