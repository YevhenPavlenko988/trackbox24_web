import { useMemo } from 'react'
import { useTranslation } from 'react-i18next'
import { useSearchParams } from 'react-router'
import { toast } from 'sonner'
import type { ClientFormValues } from '@/features/clients/schema'
import { showApiError } from '@/lib/api/problem'
import type { MoveDraftResponse } from '@/lib/api/types'
import { useLinkParcel, useMoveDraft } from './queries'

/**
 * {@code ?fromInbox=<conversation>} on «new move» / «new parcel»: what the conversation knows (client, channel, notes)
 * and linking what was made back to it.
 */
export function useFromInbox() {
  const { t } = useTranslation('inbox')
  const [searchParams] = useSearchParams()
  const fromInbox = Number(searchParams.get('fromInbox')) || undefined
  const draft = useMoveDraft(fromInbox).data
  const linkParcel = useLinkParcel()

  /** Links the created parcel or move to the conversation (it becomes «оформлено»); a failure is only shown. */
  const link = async (parcelId: number | undefined, kind: 'MOVE' | 'PARCEL') => {
    if (fromInbox == null || parcelId == null) return
    try {
      await linkParcel.mutateAsync({ id: fromInbox, parcelId })
      toast.success(t(kind === 'MOVE' ? 'fromInbox.linked' : 'fromInbox.linkedParcel'))
    } catch (e) {
      showApiError(e)
    }
  }

  const clientDefaults = useMemo(() => (draft ? clientDefaultsOf(draft) : undefined), [draft])
  return { fromInbox, draft, link, clientDefaults }
}

/** A new client as the conversation knows them. */
export function clientDefaultsOf(draft: MoveDraftResponse): Partial<ClientFormValues> {
  return {
    firstName: draft.firstName ?? '',
    lastName: draft.lastName ?? '',
    phone: draft.phone ?? '',
    email: draft.email ?? '',
    channel: draft.channel ?? '',
    channelDetails: draft.channelDetails ?? '',
  }
}
