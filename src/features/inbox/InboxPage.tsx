import { cn } from 'cn'
import { Inbox, MessagesSquare, Settings } from 'lucide-react'
import { useLayoutEffect, useRef, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { NavLink, useLocation, useParams } from 'react-router'
import { Pagination } from '@/components/common/Pagination'
import { LinkButton } from '@/components/common/LinkButton'
import { PageHeader } from '@/components/layout/PageHeader'
import { Skeleton } from '@/components/ui/skeleton'
import { Switch } from '@/components/ui/switch'
import { Tabs, TabsList, TabsTrigger } from '@/components/ui/tabs'
import { useAccess } from '@/features/auth/access'
import { useCurrentCompany } from '@/features/companies/queries'
import { PushToggle } from '@/features/push/PushToggle'
import { ChannelIcon } from '@/features/channels/channel'
import { useListParams } from '@/hooks/use-list-params'
import type { Channel, ConversationResponse, InboxStatus } from '@/lib/api/types'
import { ClientAvatar } from './ClientAvatar'
import { ConversationView } from './ConversationView'
import { ACTIVE_STATUSES, contactTitle, shortTime } from './inbox'
import { InboxStatusBadge } from './parts'
import { useConversations } from './queries'

type Filter = 'active' | 'all' | 'mine' | InboxStatus

/** «Вхідні»: the conversations on the left, the open one on the right (one at a time on a phone). */
export function InboxPage() {
  const { t } = useTranslation(['inbox', 'common'])
  const { id } = useParams()
  const selectedId = id ? Number(id) : undefined
  const access = useAccess()
  const company = useCurrentCompany(access.canUseInbox)
  // notifications are for the people who answer: managers and representatives, not an admin looking in
  const canNotify = access.canAnswerInbox
  const { page, size, get, set, setPage, setSize } = useListParams({ size: 30 })
  const filter = (get('filter') as Filter | undefined) ?? 'active'
  const unreadFirst = get('newest') !== '1'
  const source = INBOX_CHANNELS.find((ch) => ch === get('source'))

  const statuses: InboxStatus[] | undefined =
    filter === 'active' ? ACTIVE_STATUSES : filter === 'all' || filter === 'mine' ? undefined : [filter]
  const moduleOn = company.data?.messengersEnabled === true
  const list = useConversations({ status: statuses, channel: source ? [source] : undefined, mine: filter === 'mine', unreadFirst, page, size }, moduleOn)
  const { search } = useLocation()
  const [fill, height] = useFillViewport<HTMLDivElement>()

  if (company.data && !moduleOn) {
    return (
      <>
        <PageHeader title={t('inbox:title')} description={t('inbox:description')} />
        <div className="flex flex-col items-center gap-2 rounded-xl border border-dashed p-10 text-center" data-testid="inbox-module-off">
          <MessagesSquare className="size-8 text-muted-foreground" />
          <p className="font-medium">{t('inbox:moduleOff')}</p>
          <p className="max-w-md text-sm text-muted-foreground">{t('inbox:moduleOffHint')}</p>
        </div>
      </>
    )
  }

  return (
    <>
      <PageHeader
        title={t('inbox:title')}
        description={t('inbox:description')}
        actions={
          <>
            {canNotify && <PushToggle />}
            {(access.canEdit || access.isAdmin || access.isViewer) && (
              <LinkButton variant="outline" size="sm" to="/company#messengers">
                <Settings />
                {t('inbox:settingsLink')}
              </LinkButton>
            )}
          </>
        }
      />
      <div ref={fill} style={{ height }} className="grid gap-4 lg:grid-cols-[minmax(20rem,28rem)_1fr]">
        <section className={cn('flex min-h-0 min-w-0 flex-col gap-3 overflow-y-auto', selectedId != null && 'hidden lg:flex')}>
          <div className="flex flex-col gap-2">
            <Tabs value={filter} onValueChange={(v) => set({ filter: v === 'active' ? undefined : String(v) })}>
              <TabsList className="flex-wrap">
                <TabsTrigger value="active">{t('inbox:filters.active')}</TabsTrigger>
                {!access.isViewer && !access.companyMode && <TabsTrigger value="mine">{t('inbox:filters.mine')}</TabsTrigger>}
                <TabsTrigger value="DONE">{t('inbox:status.DONE')}</TabsTrigger>
                <TabsTrigger value="REJECTED">{t('inbox:status.REJECTED')}</TabsTrigger>
                <TabsTrigger value="all">{t('inbox:filters.all')}</TabsTrigger>
              </TabsList>
            </Tabs>
            <div className="flex flex-wrap items-center justify-between gap-x-3 gap-y-2">
              <div className="flex items-center gap-1" role="group" aria-label={t('inbox:filters.source')} data-testid="inbox-source-filter">
                <button
                  type="button"
                  aria-pressed={!source}
                  onClick={() => set({ source: undefined })}
                  className={cn(
                    'h-7 rounded-full px-2.5 text-xs font-medium transition-colors focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none',
                    !source ? 'bg-foreground text-background' : 'text-muted-foreground hover:bg-muted hover:text-foreground',
                  )}
                >
                  {t('inbox:filters.allSources')}
                </button>
                {INBOX_CHANNELS.map((ch) => (
                  <SourceButton key={ch} channel={ch} active={source === ch} dimmed={source != null && source !== ch}
                    onClick={() => set({ source: source === ch ? undefined : ch })} />
                ))}
              </div>
              <label className="flex items-center gap-2 text-sm text-muted-foreground">
                <Switch checked={unreadFirst} onCheckedChange={(v) => set({ newest: v ? undefined : '1' })} />
                {t('inbox:filters.unreadFirst')}
              </label>
            </div>
          </div>
          {list.isPending ? (
            <div className="flex flex-col gap-2">
              {Array.from({ length: 5 }, (_, i) => (
                <Skeleton key={i} className="h-16 w-full" />
              ))}
            </div>
          ) : (list.data?.content.length ?? 0) === 0 ? (
            <div className="flex flex-col items-center gap-2 rounded-xl border border-dashed px-6 py-12 text-center">
              <Inbox className="size-8 text-muted-foreground" />
              <p className="font-medium">{t('inbox:empty')}</p>
              <p className="max-w-sm text-sm text-muted-foreground">{t('inbox:emptyHint')}</p>
            </div>
          ) : (
            <ul className="flex flex-col divide-y overflow-hidden rounded-xl border bg-card" data-testid="inbox-list">
              {list.data!.content.map((c) => (
                <ConversationRow key={c.id} conversation={c} active={c.id === selectedId} search={search} />
              ))}
            </ul>
          )}
          {list.data && <Pagination page={list.data} onPageChange={setPage} onSizeChange={setSize} />}
        </section>
        <section className={cn('min-h-0 min-w-0', selectedId == null && 'hidden lg:block')}>
          {selectedId != null ? (
            <ConversationView id={selectedId} backTo={`/inbox${search}`} />
          ) : (
            <div className="flex h-full min-h-60 items-center justify-center rounded-xl border border-dashed text-sm text-muted-foreground">
              {t('inbox:pick')}
            </div>
          )}
        </section>
      </div>
    </>
  )
}

/** The messengers «Вхідні» receives from (Facebook: Messenger and its lead forms). */
const INBOX_CHANNELS: Channel[] = ['INSTAGRAM', 'FACEBOOK', 'WHATSAPP', 'TELEGRAM']

/** A source's mark as a toggle: the chosen one ringed, the others faded while one is chosen. */
function SourceButton({ channel, active, dimmed, onClick }: { channel: Channel; active: boolean; dimmed: boolean; onClick: () => void }) {
  const { t } = useTranslation('common')
  const label = t(`channel.${channel}`)
  return (
    <button
      type="button"
      aria-pressed={active}
      aria-label={label}
      title={label}
      onClick={onClick}
      className={cn(
        'inline-flex size-7 items-center justify-center rounded-full transition focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none',
        active && 'ring-2 ring-foreground ring-offset-1 ring-offset-background',
        dimmed && 'opacity-35 grayscale hover:opacity-100 hover:grayscale-0',
      )}
    >
      <ChannelIcon channel={channel} className="size-6 text-[9px]" />
    </button>
  )
}

function ConversationRow({ conversation: c, active, search }: { conversation: ConversationResponse; active: boolean; search: string }) {
  const { t } = useTranslation('inbox')
  const unread = (c.unreadCount ?? 0) > 0
  return (
    <li>
      <NavLink
        to={`/inbox/${c.id}${search}`}
        className={cn('flex items-start gap-3 px-3 py-3 transition-colors hover:bg-muted/60',
          // the open one stands out from the page: a tint and a bar of the brand's colour on the left
          active && 'bg-brand/10 shadow-[inset_3px_0_0_var(--color-brand)] hover:bg-brand/15')}
        data-testid="inbox-row"
      >
        <ClientAvatar conversation={c} />
        <div className="flex min-w-0 flex-1 flex-col gap-0.5">
          <div className="flex items-center gap-2">
            <span className={cn('truncate', unread ? 'font-semibold' : 'font-medium')}>{contactTitle(c, t('unknownContact'))}</span>
            <span className="ml-auto shrink-0 text-xs text-muted-foreground">{shortTime(c.lastMessageAt)}</span>
          </div>
          <div className="flex items-center gap-2">
            <span className={cn('line-clamp-1 text-sm', unread ? 'text-foreground' : 'text-muted-foreground')}>
              {c.lead ? `${t('lead')}${c.leadFormName ? ` «${c.leadFormName}»` : ''}` : c.lastMessageText}
            </span>
            {unread && (
              <span className="ml-auto inline-flex h-5 min-w-5 shrink-0 items-center justify-center rounded-full bg-brand px-1.5 text-[11px] font-semibold text-white">
                {c.unreadCount}
              </span>
            )}
          </div>
          <div className="flex flex-wrap items-center gap-1.5 pt-0.5">
            <InboxStatusBadge status={c.status} className="h-5 px-1.5 text-[11px]" />
            {c.assigneeName && <span className="truncate text-xs text-muted-foreground">{c.assigneeName}</span>}
            {c.parcelCode && <span className="text-xs font-medium text-muted-foreground">{c.parcelCode}</span>}
          </div>
        </div>
      </NavLink>
    </li>
  )
}


// The bottom padding of <main> (p-6)
const MAIN_PADDING = 24
// Below this the page scrolls instead: a phone held sideways, a very small window
const MIN_HEIGHT = 420

/**
 * The height from the element's top to the bottom of the window: the list and the conversation fit the screen, the
 * reply box stays in sight, and only the messages scroll. Measured, as the headers above wrap on narrow screens.
 */
function useFillViewport<T extends HTMLElement>() {
  const ref = useRef<T>(null)
  const [height, setHeight] = useState<number>()
  useLayoutEffect(() => {
    const el = ref.current
    if (!el) return
    const update = () => {
      const top = el.getBoundingClientRect().top + window.scrollY
      setHeight(Math.max(Math.floor(window.innerHeight - top - MAIN_PADDING), MIN_HEIGHT))
    }
    update()
    const observer = new ResizeObserver(update)
    if (el.parentElement) observer.observe(el.parentElement)
    window.addEventListener('resize', update)
    return () => {
      observer.disconnect()
      window.removeEventListener('resize', update)
    }
  }, [])
  return [ref, height] as const
}
