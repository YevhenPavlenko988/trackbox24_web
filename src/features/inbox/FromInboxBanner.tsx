import { MessageCircle, UserPlus } from 'lucide-react'
import { useMemo, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { Button } from '@/components/ui/button'
import { Card, CardContent } from '@/components/ui/card'
import { ChannelIcon } from '@/features/channels/channel'
import { ClientCreateDialog } from '@/features/clients/ClientCreateDialog'
import type { MoveDraftResponse } from '@/lib/api/types'
import { formatPhone } from '@/lib/format'
import { clientDefaultsOf } from './fromInbox'

/** Who the conversation is with, above the form; the client is created from it when the company does not know them yet. */
export function FromInboxBanner({ draft, onClientCreated }: { draft: MoveDraftResponse; onClientCreated: (clientId: number) => void }) {
  const { t } = useTranslation('inbox')
  const [creatingClient, setCreatingClient] = useState(false)
  const clientDefaults = useMemo(() => clientDefaultsOf(draft), [draft])
  const name = [draft.firstName, draft.lastName].filter(Boolean).join(' ')
  return (
    <>
      <Card className="mb-6" data-testid="from-inbox">
        <CardContent className="flex flex-wrap items-center gap-3 text-sm">
          <MessageCircle className="size-5 text-muted-foreground" />
          <span className="font-medium">{t('fromInbox.title')}</span>
          {draft.channel && <ChannelIcon channel={draft.channel} />}
          <span>
            {name}
            {draft.phone && ` · ${formatPhone(draft.phone)}`}
            {draft.channelDetails && draft.channelDetails !== name && <span className="text-muted-foreground"> · {draft.channelDetails}</span>}
          </span>
          {draft.clientId != null ? (
            <span className="text-muted-foreground">{t('fromInbox.existing', { name: draft.clientName ?? '' })}</span>
          ) : (
            <Button type="button" size="sm" variant="outline" className="ml-auto" onClick={() => setCreatingClient(true)}>
              <UserPlus />
              {t('fromInbox.createClient')}
            </Button>
          )}
        </CardContent>
      </Card>
      <ClientCreateDialog
        open={creatingClient}
        onOpenChange={setCreatingClient}
        initialValues={clientDefaults}
        onCreated={(c) => onClientCreated(c.id!)}
      />
    </>
  )
}
