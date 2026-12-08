import { useMutation, useQuery } from '@tanstack/react-query'
import { api } from '@/lib/api/client'
import { unwrap } from '@/lib/api/problem'

/** Whether the server sends notifications, and its key. */
export function usePushConfig(enabled: boolean) {
  return useQuery({ queryKey: ['push', 'config'], queryFn: () => unwrap(api.GET('/api/push/config')), enabled, staleTime: Infinity })
}

type Body = { endpoint: string; keys: { p256dh: string; auth: string } }

export function useSavePushSubscription() {
  return useMutation({ mutationFn: (body: Body) => unwrap(api.PUT('/api/push/subscription', { body })) })
}

export function useDeletePushSubscription() {
  return useMutation({ mutationFn: (endpoint: string) => unwrap(api.DELETE('/api/push/subscription', { body: { endpoint } })) })
}
