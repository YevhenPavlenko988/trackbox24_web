import { useQueryClient } from '@tanstack/react-query'
import { useEffect, useSyncExternalStore } from 'react'
import { getViewCompanyId } from '@/features/auth/companyView'
import { getToken } from '@/features/auth/token'

// the query keys of queries.ts (not imported: queries.ts reads the connection state from here)

/*
 * «Вхідні» live: the server announces every change of a conversation over Server-Sent Events
 * (GET /api/inbox/stream: `event: inbox`, `data: {"conversationId": N}`), and the page asks again for just what changed.
 * Read with fetch, not EventSource: EventSource cannot send the Authorization header.
 */

let connected = false
const listeners = new Set<() => void>()

function setConnected(value: boolean) {
  if (connected === value) return
  connected = value
  listeners.forEach((l) => l())
}

/** Whether the stream is open: while it is, the inbox only polls now and then as a fallback. */
export function useInboxLiveConnected(): boolean {
  return useSyncExternalStore(
    (l) => {
      listeners.add(l)
      return () => listeners.delete(l)
    },
    () => connected,
  )
}

const RETRY_MS = 3_000
// spread over this, so the tabs of a restarted server do not all come back in the same second
const RETRY_JITTER_MS = 5_000
// a refusal that will not pass by itself soon (no module, a role without the inbox, too many tabs)
const REFUSED_RETRY_MS = 60_000
// 404: live updates are switched off on the server (INBOX_LIVE_ENABLED); look again now and then
const OFF_RETRY_MS = 5 * 60_000
// the server pings every 25 s: this long without a byte means the connection died without telling us
// (a server restart behind a proxy), so drop it and connect again
const SILENCE_MS = 60_000

/** Keeps the stream open while the inbox is available; mounted once, in the app shell. */
export function useInboxLive(enabled: boolean) {
  const queryClient = useQueryClient()

  useEffect(() => {
    if (!enabled) return
    let stopped = false
    let controller: AbortController | undefined
    let timer: number | undefined
    let watchdog: number | undefined
    let opened = false

    const onEvent = (name: string, data: string) => {
      if (name !== 'inbox') return
      let id: unknown
      try {
        id = (JSON.parse(data) as { conversationId?: unknown }).conversationId
      } catch {
        return
      }
      void queryClient.invalidateQueries({ queryKey: ['inbox', 'list'] })
      void queryClient.invalidateQueries({ queryKey: ['inbox', 'unread'] })
      if (typeof id === 'number') void queryClient.invalidateQueries({ queryKey: ['inbox', 'detail', id] })
    }

    const connect = async () => {
      const current = new AbortController()
      controller = current
      let wait = RETRY_MS
      const quiet = () => {
        window.clearTimeout(watchdog)
        watchdog = window.setTimeout(() => current.abort(), SILENCE_MS)
      }
      try {
        const headers: Record<string, string> = { Accept: 'text/event-stream' }
        const token = getToken()
        if (token) headers.Authorization = `Bearer ${token}`
        const companyId = getViewCompanyId()
        if (companyId != null) headers['X-Company-Id'] = String(companyId)
        quiet()
        const res = await fetch('/api/inbox/stream', { headers, cache: 'no-store', signal: current.signal })
        if (!res.ok || !res.body) {
          // 401: the next ordinary request sends the user to the login page
          if (res.status === 401 || res.status === 403 || res.status === 429) wait = REFUSED_RETRY_MS
          if (res.status === 404) wait = OFF_RETRY_MS
          return
        }
        setConnected(true)
        // whatever changed while there was no stream (on the first connect the page has just loaded it)
        if (opened) void queryClient.invalidateQueries({ queryKey: ['inbox'] })
        opened = true
        const reader = res.body.pipeThrough(new TextDecoderStream()).getReader()
        let buffer = ''
        for (;;) {
          quiet()
          const { value, done } = await reader.read()
          if (done) break
          buffer += value.replace(/\r/g, '')
          let end
          while ((end = buffer.indexOf('\n\n')) >= 0) {
            const block = buffer.slice(0, end)
            buffer = buffer.slice(end + 2)
            let name = 'message'
            const data: string[] = []
            for (const line of block.split('\n')) {
              if (line.startsWith('event:')) name = line.slice(6).trim()
              else if (line.startsWith('data:')) data.push(line.slice(5).trimStart())
            }
            if (data.length) onEvent(name, data.join('\n'))
          }
        }
      } catch {
        // the network dropped, or the page closed the stream: try again below
      } finally {
        window.clearTimeout(watchdog)
        current.abort() // a stream left by the watchdog or a refusal must not stay open
        setConnected(false)
        if (!stopped) timer = window.setTimeout(() => void connect(), wait + Math.random() * RETRY_JITTER_MS)
      }
    }

    void connect()
    return () => {
      stopped = true
      window.clearTimeout(timer)
      window.clearTimeout(watchdog)
      controller?.abort()
      setConnected(false)
    }
  }, [enabled, queryClient])
}
