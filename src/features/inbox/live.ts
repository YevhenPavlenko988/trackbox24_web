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
// a refusal that will not pass by itself soon (no module, a role without the inbox, too many tabs)
const REFUSED_RETRY_MS = 60_000

/** Keeps the stream open while the inbox is available; mounted once, in the app shell. */
export function useInboxLive(enabled: boolean) {
  const queryClient = useQueryClient()

  useEffect(() => {
    if (!enabled) return
    let stopped = false
    let controller: AbortController | undefined
    let timer: number | undefined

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
      controller = new AbortController()
      let wait = RETRY_MS
      try {
        const headers: Record<string, string> = { Accept: 'text/event-stream' }
        const token = getToken()
        if (token) headers.Authorization = `Bearer ${token}`
        const companyId = getViewCompanyId()
        if (companyId != null) headers['X-Company-Id'] = String(companyId)
        const res = await fetch('/api/inbox/stream', { headers, cache: 'no-store', signal: controller.signal })
        if (!res.ok || !res.body) {
          // 401: the next ordinary request sends the user to the login page
          if (res.status === 401 || res.status === 403 || res.status === 429) wait = REFUSED_RETRY_MS
          return
        }
        setConnected(true)
        // whatever changed while there was no stream
        void queryClient.invalidateQueries({ queryKey: ['inbox'] })
        const reader = res.body.pipeThrough(new TextDecoderStream()).getReader()
        let buffer = ''
        for (;;) {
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
        setConnected(false)
        if (!stopped) timer = window.setTimeout(() => void connect(), wait)
      }
    }

    void connect()
    return () => {
      stopped = true
      window.clearTimeout(timer)
      controller?.abort()
      setConnected(false)
    }
  }, [enabled, queryClient])
}
