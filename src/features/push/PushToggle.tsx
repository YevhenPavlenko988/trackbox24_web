import { Bell, BellOff } from 'lucide-react'
import { useEffect, useRef, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { toast } from 'sonner'
import { Label } from '@/components/ui/label'
import { Switch } from '@/components/ui/switch'
import { Tooltip, TooltipContent, TooltipTrigger } from '@/components/ui/tooltip'
import { showApiError } from '@/lib/api/problem'
import { currentSubscription, pushSupported, subscribeDevice, subscriptionBody } from './browserPush'
import { useDeletePushSubscription, usePushConfig, useSavePushSubscription } from './queries'

type State = 'checking' | 'on' | 'off' | 'denied'

/**
 * «Сповіщення в браузері» for this device: new messages and leads of «Вхідні» pop up even with the tab closed. The
 * browser asks for permission only when the switch is turned on. Hidden when the browser or the server cannot do it.
 */
export function PushToggle() {
  const { t } = useTranslation('inbox')
  const supported = pushSupported()
  const config = usePushConfig(supported).data
  const save = useSavePushSubscription()
  const remove = useDeletePushSubscription()
  const [state, setState] = useState<State>('checking')
  const [busy, setBusy] = useState(false)
  const synced = useRef(false)
  const saveSubscription = save.mutateAsync

  // what this device already has; an existing one is told to the server again (it may have been someone else's)
  useEffect(() => {
    if (!supported || !config?.enabled) return
    let cancelled = false
    void currentSubscription().then((subscription) => {
      if (cancelled) return
      if (subscription && Notification.permission === 'granted') {
        setState('on')
        if (!synced.current) {
          synced.current = true
          saveSubscription(subscriptionBody(subscription)).catch(() => undefined)
        }
      } else {
        setState(Notification.permission === 'denied' ? 'denied' : 'off')
      }
    })
    return () => {
      cancelled = true
    }
  }, [supported, config?.enabled, saveSubscription])

  if (!supported || !config?.enabled || !config.publicKey) return null

  const turnOn = async () => {
    const permission = await Notification.requestPermission()
    if (permission !== 'granted') {
      setState(permission === 'denied' ? 'denied' : 'off')
      toast.error(t('push.notAllowed'))
      return
    }
    const subscription = await subscribeDevice(config.publicKey!)
    await save.mutateAsync(subscriptionBody(subscription))
    setState('on')
    toast.success(t('push.enabled'))
  }

  const turnOff = async () => {
    const subscription = await currentSubscription()
    if (subscription) {
      await remove.mutateAsync(subscription.endpoint)
      await subscription.unsubscribe()
    }
    setState('off')
  }

  const toggle = async (on: boolean) => {
    setBusy(true)
    try {
      await (on ? turnOn() : turnOff())
    } catch (e) {
      showApiError(e)
    } finally {
      setBusy(false)
    }
  }

  const control = (
    <div className="flex items-center gap-2 rounded-lg border px-3 py-1.5" data-testid="push-toggle">
      {state === 'on' ? <Bell className="size-4 text-muted-foreground" /> : <BellOff className="size-4 text-muted-foreground" />}
      <Label htmlFor="inbox-push" className="text-sm font-normal">
        {t('push.label')}
      </Label>
      <Switch
        id="inbox-push"
        checked={state === 'on'}
        disabled={busy || state === 'checking' || state === 'denied'}
        onCheckedChange={(c) => void toggle(c)}
      />
    </div>
  )
  if (state !== 'denied') return control
  return (
    <Tooltip>
      <TooltipTrigger render={<span />}>{control}</TooltipTrigger>
      <TooltipContent>{t('push.blocked')}</TooltipContent>
    </Tooltip>
  )
}
