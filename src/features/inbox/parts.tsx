import { cn } from 'cn'
import { FileText, Paperclip } from 'lucide-react'
import { useTranslation } from 'react-i18next'
import { toast } from 'sonner'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { getViewCompanyId } from '@/features/auth/companyView'
import { getToken } from '@/features/auth/token'
import type { InboxMessageResponse, InboxStatus } from '@/lib/api/types'

const STATUS_STYLES: Record<InboxStatus, string> = {
  NEW: 'bg-sky-100 text-sky-900 dark:bg-sky-900/40 dark:text-sky-200',
  IN_PROGRESS: 'bg-amber-100 text-amber-900 dark:bg-amber-900/40 dark:text-amber-200',
  DONE: 'bg-emerald-100 text-emerald-900 dark:bg-emerald-900/40 dark:text-emerald-200',
  REJECTED: 'bg-muted text-muted-foreground',
}

export function InboxStatusBadge({ status, className }: { status?: InboxStatus; className?: string }) {
  const { t } = useTranslation('inbox')
  if (!status) return null
  return (
    <Badge variant="secondary" className={cn(STATUS_STYLES[status], className)}>
      {t(`status.${status}`)}
    </Badge>
  )
}

type Attachment = Record<string, unknown>

/** Instagram and Messenger send a link (`url` or `payload.url`); WhatsApp a `media_id` Leads Hub serves. */
function attachmentUrl(a: Attachment): string | undefined {
  const direct = a.url
  if (typeof direct === 'string') return direct
  const payload = a.payload
  if (payload && typeof payload === 'object' && typeof (payload as Attachment).url === 'string') return (payload as Attachment).url as string
  return undefined
}

function safeHttpUrl(url: string | undefined): string | undefined {
  if (!url) return undefined
  try {
    const u = new URL(url)
    return u.protocol === 'https:' || u.protocol === 'http:' ? u.toString() : undefined
  } catch {
    return undefined
  }
}

/** A WhatsApp file comes through our API with the token, so it is fetched and opened as a blob. */
async function openMedia(messageId: number, mediaId: string, failed: string) {
  const tab = window.open('', '_blank')
  try {
    const headers: Record<string, string> = {}
    const token = getToken()
    if (token) headers.Authorization = `Bearer ${token}`
    const company = getViewCompanyId()
    if (company != null) headers['X-Company-Id'] = String(company)
    const response = await fetch(`/api/inbox/messages/${messageId}/media/${encodeURIComponent(mediaId)}`, { headers })
    if (!response.ok) throw new Error(String(response.status))
    const url = URL.createObjectURL(await response.blob())
    if (tab) tab.location.href = url
    else window.open(url, '_blank')
    setTimeout(() => URL.revokeObjectURL(url), 60_000)
  } catch {
    tab?.close()
    toast.error(failed)
  }
}

function Attachments({ message }: { message: InboxMessageResponse }) {
  const { t } = useTranslation('inbox')
  const list = (message.attachments ?? []) as Attachment[]
  if (list.length === 0) return null
  return (
    <div className="mt-1 flex flex-col gap-1">
      {list.map((a, i) => {
        const type = typeof a.type === 'string' ? a.type : ''
        const url = safeHttpUrl(attachmentUrl(a))
        const mediaId = typeof a.media_id === 'string' ? a.media_id : undefined
        if (url && type === 'image') {
          return (
            <a key={i} href={url} target="_blank" rel="noreferrer noopener">
              <img src={url} alt={t('attachment')} className="max-h-60 max-w-full rounded-md" loading="lazy" referrerPolicy="no-referrer" />
            </a>
          )
        }
        if (url) {
          return (
            <a key={i} href={url} target="_blank" rel="noreferrer noopener" className="inline-flex items-center gap-1 text-sm underline underline-offset-4">
              <Paperclip className="size-3.5" />
              {type || t('attachment')}
            </a>
          )
        }
        if (mediaId && message.id != null) {
          return (
            <Button key={i} type="button" variant="outline" size="sm" className="self-start" onClick={() => void openMedia(message.id!, mediaId, t('fileFailed'))}>
              <FileText />
              {t('openFile')}
              {type && <span className="text-muted-foreground">· {type}</span>}
            </Button>
          )
        }
        return (
          <span key={i} className="inline-flex items-center gap-1 text-sm text-muted-foreground">
            <Paperclip className="size-3.5" />
            {type || t('attachment')}
          </span>
        )
      })}
    </div>
  )
}

export function MessageBubble({ message, time }: { message: InboxMessageResponse; time: string }) {
  const { t } = useTranslation('inbox')
  const out = message.direction === 'OUT'
  return (
    <div className={cn('flex', out ? 'justify-end' : 'justify-start')}>
      <div
        className={cn(
          'max-w-[85%] rounded-2xl px-3.5 py-2 text-sm shadow-xs',
          out ? 'rounded-br-sm bg-primary text-primary-foreground' : 'rounded-bl-sm border bg-card text-card-foreground',
        )}
      >
        {message.text && <p className="break-words whitespace-pre-wrap">{message.text}</p>}
        <Attachments message={message} />
        <p className={cn('mt-1 text-[11px]', out ? 'text-primary-foreground/70' : 'text-muted-foreground')}>
          {out && (message.sentByName || t('conversation.you'))}
          {out && ' · '}
          {time}
        </p>
      </div>
    </div>
  )
}
