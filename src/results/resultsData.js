import { supabase } from '../lib/supabase.js'
import { hostLobbyPath, lobbyIdFromPath } from '../sessions/sessionData.js'

export const historyPath = '/host/history'
export const resultsPath = id => hostLobbyPath(id) + '/results'
export const resultsIdFromPath = path => path.endsWith('/results') ? lobbyIdFromPath(path.slice(0, -8), 'host') : null

export const wholeNumber = new Intl.NumberFormat()
export const sessionDate = new Intl.DateTimeFormat(undefined, { dateStyle: 'medium', timeStyle: 'short' })

const percentFormat = new Intl.NumberFormat(undefined, { style: 'percent', maximumFractionDigits: 1 })
export const percent = (part, total) => percentFormat.format(total ? part / total : 0)

const pageSize = 20

export async function readHistory(cursor, signal) {
  const args = cursor ? { before_ended_at: cursor.ended_at, before_id: cursor.id } : {}
  const { data, error } = await supabase.rpc('list_host_session_history', args).abortSignal(signal)
  if (error) throw error
  const entries = data.slice(0, pageSize)
  return { entries, next: data.length > pageSize ? entries.at(-1) : null }
}
