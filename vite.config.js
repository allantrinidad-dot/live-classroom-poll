import react from '@vitejs/plugin-react'
import { defineConfig, loadEnv } from 'vite'
import { getSupabaseConfig } from './src/lib/supabaseConfig.js'

export default defineConfig(({ mode }) => {
  const config = getSupabaseConfig(loadEnv(mode, process.cwd()))
  return {
    define: { __POLL_SUPABASE_CONFIG__: JSON.stringify(config) },
    plugins: [react()],
  }
})
