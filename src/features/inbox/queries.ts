import { keepPreviousData, useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { api } from '@/lib/api/client'
import { normalizePage } from '@/lib/api/page'
import { unwrap } from '@/lib/api/problem'
import type { Channel, InboxStatus } from '@/lib/api/types'
import { useInboxLiveConnected } from './live'

export const inboxKeys = {
  all: ['inbox'] as const,
  list: (params: InboxListParams) => ['inbox', 'list', params] as const,
  detail: (id: number) => ['inbox', 'detail', id] as const,
  unread: ['inbox', 'unread'] as const,
  team: ['inbox', 'team'] as const,
  draft: (id: number) => ['inbox', 'draft', id] as const,
}

export type InboxListParams = { status?: InboxStatus[]; channel?: Channel[]; mine?: boolean; unreadFirst?: boolean; page?: number; size?: number }

// While the server's event stream is open, changes arrive by themselves and polling is only a fallback; without it the
// page asks again every few seconds. Either way it asks at once when the tab comes back.
const POLL = 5_000
const FALLBACK = 60_000

/** The conversations, unread first; new messages appear without a reload (see live.ts). */
export function useConversations(params: InboxListParams, enabled = true) {
  const live = useInboxLiveConnected()
  return useQuery({
    queryKey: inboxKeys.list(params),
    queryFn: async () =>
      normalizePage(
        await unwrap(
          api.GET('/api/inbox/conversations', {
            params: { query: { status: params.status, channel: params.channel, mine: params.mine, unreadFirst: params.unreadFirst, page: params.page, size: params.size } },
          }),
        ),
      ),
    placeholderData: keepPreviousData,
    enabled,
    refetchInterval: live ? FALLBACK : POLL,
    refetchOnWindowFocus: 'always',
  })
}

/** Conversations with unread messages, for the counter in the menu. */
export function useInboxUnread(enabled: boolean) {
  const live = useInboxLiveConnected()
  return useQuery({
    queryKey: inboxKeys.unread,
    queryFn: () => unwrap<{ conversations?: number; messages?: number }>(api.GET('/api/inbox/unread-count')),
    enabled,
    refetchInterval: live ? FALLBACK : 15_000,
    refetchOnWindowFocus: 'always',
  })
}

/** One conversation with its messages; opening it marks it read (for a manager or representative). */
export function useConversation(id: number | undefined) {
  const queryClient = useQueryClient()
  const live = useInboxLiveConnected()
  return useQuery({
    queryKey: inboxKeys.detail(id ?? 0),
    queryFn: async () => {
      const data = await unwrap(api.GET('/api/inbox/conversations/{id}', { params: { path: { id: id! } } }))
      void queryClient.invalidateQueries({ queryKey: inboxKeys.unread })
      void queryClient.invalidateQueries({ queryKey: ['inbox', 'list'] })
      return data
    },
    enabled: id != null,
    // a new client message, or whether a reply on its way went
    refetchInterval: live ? FALLBACK : POLL,
    refetchOnWindowFocus: 'always',
  })
}

export function useInboxTeam(enabled = true) {
  return useQuery({ queryKey: inboxKeys.team, queryFn: () => unwrap(api.GET('/api/inbox/team')), enabled, staleTime: 5 * 60_000 })
}

export function useMoveDraft(id: number | undefined) {
  return useQuery({
    queryKey: inboxKeys.draft(id ?? 0),
    queryFn: () => unwrap(api.GET('/api/inbox/conversations/{id}/move-draft', { params: { path: { id: id! } } })),
    enabled: id != null,
  })
}

function useInvalidateConversation(id: number) {
  const queryClient = useQueryClient()
  return () => {
    void queryClient.invalidateQueries({ queryKey: inboxKeys.detail(id) })
    void queryClient.invalidateQueries({ queryKey: ['inbox', 'list'] })
    void queryClient.invalidateQueries({ queryKey: inboxKeys.unread })
  }
}

export function useReply(id: number) {
  const invalidate = useInvalidateConversation(id)
  return useMutation({
    mutationFn: ({ text, replyToMessageId }: { text: string; replyToMessageId?: number }) =>
      unwrap(api.POST('/api/inbox/conversations/{id}/reply', { params: { path: { id } }, body: { text, replyToMessageId } })),
    onSuccess: invalidate,
  })
}

/** A reply with a file (the text may be empty): a photo is reduced to JPEG on the server, as photos elsewhere. */
export function useReplyWithFile(id: number) {
  const invalidate = useInvalidateConversation(id)
  return useMutation({
    mutationFn: ({ file, text, replyToMessageId }: { file: File; text: string; replyToMessageId?: number }) => {
      const body = new FormData()
      body.append('file', file)
      if (text) body.append('text', text)
      if (replyToMessageId != null) body.append('replyToMessageId', String(replyToMessageId))
      return unwrap(
        api.POST('/api/inbox/conversations/{id}/reply-file', {
          params: { path: { id } },
          body: body as unknown as { file: string },
          bodySerializer: (b) => b as unknown as FormData,
        }),
      )
    },
    onSuccess: invalidate,
  })
}

/** «Надіслати ще раз» for a reply that was not sent. */
export function useResend(id: number) {
  const invalidate = useInvalidateConversation(id)
  return useMutation({
    mutationFn: (messageId: number) => unwrap(api.POST('/api/inbox/messages/{messageId}/resend', { params: { path: { messageId } } })),
    onSuccess: invalidate,
  })
}

/** Our reaction to a client's message (null takes it back): goes to the client at once. */
export function useReact(id: number) {
  const invalidate = useInvalidateConversation(id)
  return useMutation({
    mutationFn: ({ messageId, emoji }: { messageId: number; emoji: string | null }) =>
      unwrap(api.PUT('/api/inbox/messages/{messageId}/reaction', { params: { path: { messageId } }, body: { emoji: emoji ?? undefined } })),
    onSuccess: invalidate,
  })
}

/** Our Telegram reply: new text, or deleted for the client too. */
export function useEditReply(id: number) {
  const invalidate = useInvalidateConversation(id)
  return useMutation({
    mutationFn: ({ messageId, text }: { messageId: number; text: string }) =>
      unwrap(api.PUT('/api/inbox/messages/{messageId}/text', { params: { path: { messageId } }, body: { text } })),
    onSuccess: invalidate,
  })
}

export function useDeleteReply(id: number) {
  const invalidate = useInvalidateConversation(id)
  return useMutation({
    mutationFn: (messageId: number) => unwrap(api.DELETE('/api/inbox/messages/{messageId}', { params: { path: { messageId } } })),
    onSuccess: invalidate,
  })
}

export function useSetInboxStatus(id: number) {
  const invalidate = useInvalidateConversation(id)
  return useMutation({
    mutationFn: (status: InboxStatus) => unwrap(api.PUT('/api/inbox/conversations/{id}/status', { params: { path: { id } }, body: { status } })),
    onSuccess: invalidate,
  })
}

export function useAssignConversation(id: number) {
  const invalidate = useInvalidateConversation(id)
  return useMutation({
    mutationFn: (userId: number | null) =>
      unwrap(api.PUT('/api/inbox/conversations/{id}/assignee', { params: { path: { id } }, body: { userId: userId ?? undefined } })),
    onSuccess: invalidate,
  })
}

/** The parcel or move made from a conversation: linked back, the enquiry becomes done. */
export function useLinkParcel() {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: ({ id, parcelId }: { id: number; parcelId: number }) =>
      unwrap(api.PUT('/api/inbox/conversations/{id}/parcel', { params: { path: { id } }, body: { parcelId } })),
    onSuccess: () => void queryClient.invalidateQueries({ queryKey: inboxKeys.all }),
  })
}

// ---------- the company's messengers (settings) ----------

const messengersKey = (companyId: number) => ['messengers', companyId] as const

export function useMessengers(companyId: number | undefined) {
  return useQuery({
    queryKey: messengersKey(companyId ?? 0),
    queryFn: () => unwrap(api.GET('/api/companies/{id}/messengers', { params: { path: { id: companyId! } } })),
    enabled: companyId != null,
    retry: false,
  })
}

export function useEnableMessengers(companyId: number) {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: () => unwrap(api.PUT('/api/companies/{id}/messengers', { params: { path: { id: companyId } } })),
    onSuccess: (data) => queryClient.setQueryData(messengersKey(companyId), data),
  })
}

export function useDisableMessengers(companyId: number) {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: () => unwrap(api.DELETE('/api/companies/{id}/messengers', { params: { path: { id: companyId } } })),
    onSuccess: () => void queryClient.invalidateQueries({ queryKey: messengersKey(companyId) }),
  })
}

export function useConnectLink(companyId: number) {
  return useMutation({
    mutationFn: () => unwrap(api.POST('/api/companies/{id}/messengers/connect-link', { params: { path: { id: companyId } } })),
  })
}
