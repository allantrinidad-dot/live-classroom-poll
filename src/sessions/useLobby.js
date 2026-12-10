import { useEffect, useRef, useState } from 'react'
import { finished } from './sessionData.js'

const questionEvent = ['question', 'question_changed']
const rosterEvent = ['roster', 'roster_changed']
const lobbyEvent = ['lobby', 'lobby_changed']
const snapshots = {
  host: { rpc: 'get_host_lobby', topics: [rosterEvent, lobbyEvent, questionEvent] },
  student: { rpc: 'get_student_lobby', topics: [lobbyEvent, questionEvent] },
  results: { rpc: 'get_host_results', topics: [rosterEvent, lobbyEvent, questionEvent, ['results', 'results_changed']] },
}

export default function useLobby(client, audience, id) {
  const [view, setView] = useState({ status: 'loading', lobby: null, error: false, liveError: false })
  const refresh = useRef(null)

  useEffect(() => {
    const controller = new AbortController()
    let inFlight
    let queued = false
    let newestVersion = -1
    let expires
    let reconnecting = false
    const channels = new Map()
    const ready = new Set()
    const { topics, rpc } = snapshots[audience]

    function disconnectNotice() {
      if (!controller.signal.aborted) setView(previous => ({ ...previous, liveError: true }))
    }

    async function removeChannels() {
      const current = [...channels.values()]
      channels.clear()
      ready.clear()
      await Promise.allSettled(current.map(channel => client.removeChannel(channel)))
    }

    function subscribe() {
      for (const [kind, event] of topics) {
        if (channels.has(kind)) continue
        const channel = client.channel('poll:' + id + ':' + kind, { config: { private: true } })
        channels.set(kind, channel)
        channel.on('broadcast', { event }, notification => {
          if (kind === 'question') {
            const version = notification.payload?.version
            if (Number.isSafeInteger(version)) {
              if (version <= newestVersion) return
              newestVersion = version
            }
          }
          void load()
        }).subscribe(status => {
          if (controller.signal.aborted || channels.get(kind) !== channel) return
          if (status === 'SUBSCRIBED') {
            ready.add(kind)
            // Fill in changes missed while joining or reconnecting.
            if (ready.size === topics.length) void load()
          } else {
            ready.delete(kind)
            disconnectNotice()
            if (status === 'CLOSED') {
              channels.delete(kind)
              if (navigator.onLine && !reconnecting) void load()
            }
          }
        })
      }
    }

    function load() {
      queued = true
      inFlight ??= loadQueued()
      return inFlight
    }

    async function loadQueued() {
      try {
        // A burst of broadcasts needs one follow-up snapshot after the current read.
        while (queued && !controller.signal.aborted) {
          queued = false
          await readSnapshot()
        }
      } finally {
        inFlight = null
      }
    }

    async function readSnapshot() {
      try {
        const { data, error } = await client.rpc(rpc, { target_session: id }).abortSignal(controller.signal)
        if (controller.signal.aborted) return
        if (error && error.code !== '42501') throw error
        if (data && data.version < newestVersion) return
        if (data) newestVersion = data.version

        clearTimeout(expires)
        const active = data && !finished(data)
        setView({
          status: data ? 'ready' : 'missing',
          lobby: data,
          error: false,
          liveError: Boolean(active && (!navigator.onLine || ready.size < topics.length)),
        })
        if (!active) {
          void removeChannels()
          return
        }

        // This single deadline handles expiry. Other reads follow live events or reconnection.
        expires = window.setTimeout(load, Math.max(0, Date.parse(data.expires_at) - Date.now()))
        if (navigator.onLine && !reconnecting) subscribe()
      } catch {
        if (!controller.signal.aborted) {
          setView(previous => ({ ...previous, status: previous.lobby ? 'ready' : 'error', error: true }))
        }
      }
    }

    async function restoreConnection() {
      if (reconnecting || controller.signal.aborted) return
      reconnecting = true
      disconnectNotice()
      await removeChannels()
      reconnecting = false
      if (!controller.signal.aborted) void load()
    }

    refresh.current = load
    void load()
    window.addEventListener('offline', disconnectNotice)
    window.addEventListener('online', restoreConnection)
    window.addEventListener('focus', load)
    return () => {
      controller.abort()
      clearTimeout(expires)
      window.removeEventListener('offline', disconnectNotice)
      window.removeEventListener('online', restoreConnection)
      window.removeEventListener('focus', load)
      void removeChannels()
    }
  }, [client, audience, id])

  return { ...view, reload: () => refresh.current?.() }
}
