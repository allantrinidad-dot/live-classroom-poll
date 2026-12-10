import { useEffect, useRef, useState } from 'react'
import { finished } from './sessionData.js'

const eventsByAudience = {
  host: [['roster', 'roster_changed'], ['lobby', 'lobby_changed']],
  student: [['lobby', 'lobby_changed']],
}

export default function useLobby(client, audience, id) {
  const [view, setView] = useState({ status: 'loading', lobby: null, error: false, liveError: false })
  const refresh = useRef(null)

  useEffect(() => {
    const controller = new AbortController()
    let revision = 0
    let expires
    const channels = []
    const disconnected = new Set()
    const rpc = audience === 'host' ? 'get_host_lobby' : 'get_student_lobby'

    async function load() {
      const version = ++revision
      try {
        const { data, error } = await client.rpc(rpc, { target_session: id }).abortSignal(controller.signal)
        if (controller.signal.aborted || version !== revision) return
        if (error && error.code !== '42501') throw error
        clearTimeout(expires)
        setView(previous => ({ ...previous, status: data ? 'ready' : 'missing', lobby: data, error: false }))
        if (!data || finished(data)) {
          for (const channel of channels.splice(0)) void client.removeChannel(channel)
          return
        }

        // A single timer updates the expiry state. Network reads otherwise follow live events or user action.
        expires = window.setTimeout(load, Math.max(0, Date.parse(data.expires_at) - Date.now()))
        if (channels.length) return
        for (const [kind, event] of eventsByAudience[audience]) {
          const channel = client.channel('poll:' + id + ':' + kind, { config: { private: true } })
          channels.push(channel)
          channel.on('broadcast', { event }, load).subscribe(status => {
            if (controller.signal.aborted || !channels.includes(channel)) return
            if (status === 'SUBSCRIBED') {
              disconnected.delete(channel)
              void load()
            } else if (status === 'CHANNEL_ERROR' || status === 'TIMED_OUT' || status === 'CLOSED') {
              disconnected.add(channel)
            }
            setView(previous => ({ ...previous, liveError: disconnected.size > 0 }))
          })
        }
      } catch {
        if (!controller.signal.aborted && version === revision) {
          setView(previous => ({ ...previous, status: previous.lobby ? 'ready' : 'error', error: true }))
        }
      }
    }

    refresh.current = load
    void load()
    window.addEventListener('focus', load)
    return () => {
      controller.abort()
      clearTimeout(expires)
      window.removeEventListener('focus', load)
      for (const channel of channels) void client.removeChannel(channel)
    }
  }, [client, audience, id])

  return { ...view, reload: () => refresh.current?.() }
}
