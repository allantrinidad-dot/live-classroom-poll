const urlPlaceholder = 'https://your-project-ref.supabase.co'
const keyPlaceholder = 'sb_publishable_your_key'

export function getSupabaseConfig(environment) {
  const url = environment.VITE_SUPABASE_URL?.trim().replace(/\/$/, '')
  const publishableKey = environment.VITE_SUPABASE_PUBLISHABLE_KEY?.trim()

  if (url && url !== urlPlaceholder && !/^https:\/\/[a-z0-9]+\.supabase\.co$/.test(url)) {
    throw new Error('VITE_SUPABASE_URL must be a Supabase project URL.')
  }
  if (publishableKey && publishableKey !== keyPlaceholder && !/^sb_publishable_[A-Za-z0-9_-]+$/.test(publishableKey)) {
    throw new Error('VITE_SUPABASE_PUBLISHABLE_KEY must be a browser publishable key.')
  }
  if (!url || url === urlPlaceholder || !publishableKey || publishableKey === keyPlaceholder) return null

  return { url, publishableKey }
}
