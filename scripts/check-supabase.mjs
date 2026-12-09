import assert from 'node:assert/strict'
import { getSupabaseConfig } from '../src/lib/supabaseConfig.js'

try {
  const config = getSupabaseConfig(process.env)
  assert(config, 'Add the separate Classroom Poll project URL and publishable key to .env.local.')
  const headers = { apikey: config.publishableKey }

  const auth = await fetch(config.url + '/auth/v1/settings', { headers, signal: AbortSignal.timeout(10000) })
  assert(auth.ok, 'Supabase Auth returned HTTP ' + auth.status + '.')
  console.log('Supabase Auth settings returned HTTP ' + auth.status + '.')
  const settings = await auth.json()
  if (typeof settings.external?.anonymous === 'boolean') {
    console.log('Anonymous sign-ins ' + (settings.external.anonymous ? 'are enabled.' : 'are disabled.'))
  }

  const database = await fetch(config.url + '/rest/v1/host_profiles?select=id&limit=0',
    { headers, signal: AbortSignal.timeout(10000) })
  const response = await database.json()
  assert([401, 403].includes(database.status) && response.code === '42501',
    'Expected anonymous profile access to be denied. Data API returned HTTP ' + database.status + '.')
  console.log('Hosted database rejected anonymous profile access (42501).')
} catch (error) {
  console.error(error.message)
  process.exitCode = 1
}
