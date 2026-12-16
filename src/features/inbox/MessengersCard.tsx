import { CircleAlert, ExternalLink, MessageCircle, Power, RefreshCw } from 'lucide-react'
import { useEffect, useRef, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { toast } from 'sonner'
import { ConfirmDialog } from '@/components/common/ConfirmDialog'
import { Alert, AlertDescription } from '@/components/ui/alert'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card'
import { Skeleton } from '@/components/ui/skeleton'
import { useAccess } from '@/features/auth/access'
import { ChannelIcon } from '@/features/channels/channel'
import { showApiError } from '@/lib/api/problem'
import { useConnectLink, useDisableMessengers, useEnableMessengers, useMessengers } from './queries'

/**
 * «Месенджери (Instagram, Facebook, WhatsApp)»: the company's workspace in Leads Hub. A manager (or the platform admin)
 * turns it on, opens Leads Hub's cabinet to connect the accounts, and sees which ones need reconnecting.
 */
export function MessengersCard({ companyId }: { companyId: number }) {
  const { t } = useTranslation(['inbox', 'common'])
  const { canEdit, isAdmin } = useAccess()
  const canManage = canEdit || isAdmin
  const query = useMessengers(companyId)
  const enable = useEnableMessengers(companyId)
  const disable = useDisableMessengers(companyId)
  const connect = useConnectLink(companyId)
  const [confirmOff, setConfirmOff] = useState(false)
  const [manualLink, setManualLink] = useState<string>()
  const card = useRef<HTMLDivElement>(null)

  // Leads Hub's cabinet links back to /company#messengers
  useEffect(() => {
    if (window.location.hash === '#messengers' && query.data) card.current?.scrollIntoView({ block: 'start', behavior: 'smooth' })
  }, [query.data])

  const onEnable = async () => {
    try {
      await enable.mutateAsync()
      toast.success(t('inbox:settings.enabled'))
    } catch (e) {
      showApiError(e)
    }
  }

  const onConnect = async () => {
    setManualLink(undefined)
    // the tab is opened right on the click, or the browser takes it for a pop-up
    const tab = window.open('', '_blank')
    try {
      const { url } = await connect.mutateAsync()
      if (!url) return
      if (tab) {
        tab.opener = null
        tab.location.href = url
      } else {
        setManualLink(url)
        toast.info(t('inbox:settings.popupBlocked'))
      }
    } catch (e) {
      tab?.close()
      showApiError(e)
    }
  }

  const onDisable = async () => {
    try {
      await disable.mutateAsync()
      setConfirmOff(false)
      toast.success(t('inbox:settings.disabled'))
    } catch (e) {
      showApiError(e)
    }
  }

  const data = query.data
  const pages = data?.pages ?? []
  const numbers = data?.whatsappNumbers ?? []
  const bots = data?.telegramBots ?? []
  const enabled = data?.enabled === true

  return (
    <Card id="messengers" ref={card} className="scroll-mt-16" data-testid="messengers-card">
      <CardHeader className="flex flex-row flex-wrap items-start justify-between gap-3">
        <div className="flex min-w-0 flex-1 flex-col gap-1">
          <div className="flex items-center gap-2">
            <MessageCircle className="size-5 text-muted-foreground" />
            <CardTitle>{t('inbox:settings.title')}</CardTitle>
            {data?.available && (
              <Badge
                variant="outline"
                className={
                  enabled
                    ? 'border-transparent bg-emerald-100 text-emerald-900 dark:bg-emerald-900/40 dark:text-emerald-200'
                    : 'border-transparent bg-muted text-muted-foreground'
                }
              >
                {enabled ? t('inbox:settings.on') : t('inbox:settings.off')}
              </Badge>
            )}
          </div>
          <CardDescription>{t('inbox:settings.description')}</CardDescription>
        </div>
        {canManage && data?.available && (
          <div className="flex flex-wrap gap-2">
            {enabled && !data.workspaceMissing ? (
              <>
                <Button size="sm" onClick={() => void onConnect()} disabled={connect.isPending}>
                  <ExternalLink />
                  {t('inbox:settings.connect')}
                </Button>
                <Button size="sm" variant="outline" onClick={() => void query.refetch()} disabled={query.isFetching}>
                  <RefreshCw className={query.isFetching ? 'animate-spin' : undefined} />
                  {t('inbox:settings.refresh')}
                </Button>
                <Button size="sm" variant="ghost" className="text-destructive" onClick={() => setConfirmOff(true)}>
                  <Power />
                  {t('inbox:settings.disable')}
                </Button>
              </>
            ) : (
              <Button size="sm" onClick={() => void onEnable()} disabled={enable.isPending} data-testid="messengers-enable">
                <Power />
                {t('inbox:settings.enable')}
              </Button>
            )}
          </div>
        )}
      </CardHeader>
      <CardContent className="flex flex-col gap-3">
        {query.isPending ? (
          <Skeleton className="h-16 w-full" />
        ) : query.isError ? (
          <p className="text-sm text-destructive">{query.error instanceof Error ? query.error.message : ''}</p>
        ) : !data?.available ? (
          <p className="text-sm text-muted-foreground">{t('inbox:settings.unavailable')}</p>
        ) : !enabled ? null : data.workspaceMissing ? (
          <Alert>
            <CircleAlert />
            <AlertDescription>{t('inbox:settings.workspaceMissing')}</AlertDescription>
          </Alert>
        ) : (
          <>
            {data.needsReconnect && (
              <Alert variant="destructive">
                <CircleAlert />
                <AlertDescription>{t('inbox:settings.reconnectWarning')}</AlertDescription>
              </Alert>
            )}
            {pages.length === 0 && numbers.length === 0 && bots.length === 0 ? (
              <p className="text-sm text-muted-foreground">
                {t('inbox:settings.noAccounts')}. {canManage && t('inbox:settings.connectHint')}
              </p>
            ) : (
              <ul className="flex flex-col divide-y text-sm" data-testid="messengers-accounts">
                {pages.map((p) => (
                  <li key={`p-${p.pageId}`} className="flex flex-wrap items-center gap-2 py-2">
                    <ChannelIcon channel="FACEBOOK" />
                    <span className="font-medium">{p.name ?? p.pageId}</span>
                    {p.instagramUsername && (
                      <span className="inline-flex items-center gap-1.5 text-muted-foreground">
                        <ChannelIcon channel="INSTAGRAM" />
                        {t('inbox:settings.instagram', { username: p.instagramUsername })}
                      </span>
                    )}
                    {p.needsReconnect && <ReconnectBadge />}
                  </li>
                ))}
                {numbers.map((n) => (
                  <li key={`w-${n.phoneNumberId}`} className="flex flex-wrap items-center gap-2 py-2">
                    <ChannelIcon channel="WHATSAPP" />
                    <span className="font-medium">{n.displayPhoneNumber ?? n.phoneNumberId}</span>
                    {n.verifiedName && <span className="text-muted-foreground">{n.verifiedName}</span>}
                    {n.needsReconnect && <ReconnectBadge />}
                  </li>
                ))}
                {bots.map((b) => (
                  <li key={`t-${b.botId}`} className="flex flex-wrap items-center gap-2 py-2">
                    <ChannelIcon channel="TELEGRAM" />
                    <span className="font-medium">@{b.username ?? b.botId}</span>
                    {b.name && <span className="text-muted-foreground">{b.name}</span>}
                    {(b.businessAccounts?.length ?? 0) > 0 && (
                      <span className="text-muted-foreground">{t('inbox:settings.telegramBusiness', { accounts: b.businessAccounts!.join(', ') })}</span>
                    )}
                    {b.needsReconnect && <ReconnectBadge />}
                  </li>
                ))}
              </ul>
            )}
            {manualLink && (
              <a href={manualLink} target="_blank" rel="noreferrer noopener" className="text-sm font-medium underline underline-offset-4">
                {t('inbox:settings.openLink')}
              </a>
            )}
          </>
        )}
      </CardContent>
      <ConfirmDialog
        open={confirmOff}
        onOpenChange={setConfirmOff}
        title={t('inbox:settings.disableTitle')}
        description={t('inbox:settings.disableDescription')}
        confirmLabel={t('inbox:settings.disable')}
        destructive
        pending={disable.isPending}
        onConfirm={() => void onDisable()}
      />
    </Card>
  )
}

function ReconnectBadge() {
  const { t } = useTranslation('inbox')
  return (
    <Badge variant="outline" className="border-transparent bg-amber-100 text-amber-900 dark:bg-amber-900/40 dark:text-amber-200">
      {t('settings.needsReconnect')}
    </Badge>
  )
}
