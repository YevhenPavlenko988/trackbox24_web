import { cn } from 'cn'
import { Check, CheckCheck, CircleAlert, HeartOff, Clock, FileText, Image as ImageIcon, Paperclip, Pencil, Reply, RotateCw, SmilePlus, Trash2 } from 'lucide-react'
import { useEffect, useRef, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { toast } from 'sonner'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { Popover, PopoverContent, PopoverTrigger } from '@/components/ui/popover'
import { getViewCompanyId } from '@/features/auth/companyView'
import { getToken } from '@/features/auth/token'
import type { InboxMessageResponse, InboxStatus } from '@/lib/api/types'
import { quoteText } from './inbox'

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

/** A WhatsApp or Telegram file comes through our API with the token, so it is fetched as a blob. */
async function fetchMedia(messageId: number, mediaId: string): Promise<Blob> {
  const headers: Record<string, string> = {}
  const token = getToken()
  if (token) headers.Authorization = `Bearer ${token}`
  const company = getViewCompanyId()
  if (company != null) headers['X-Company-Id'] = String(company)
  const response = await fetch(`/api/inbox/messages/${messageId}/media/${encodeURIComponent(mediaId)}`, { headers })
  if (!response.ok) throw new Error(String(response.status))
  return response.blob()
}

async function openMedia(messageId: number, mediaId: string, failed: string) {
  const tab = window.open('', '_blank')
  try {
    const url = URL.createObjectURL(await fetchMedia(messageId, mediaId))
    if (tab) tab.location.href = url
    else window.open(url, '_blank')
    setTimeout(() => URL.revokeObjectURL(url), 60_000)
  } catch {
    tab?.close()
    toast.error(failed)
  }
}

/** A picture kept by WhatsApp or Telegram: fetched with the token, then shown like any other. */
function MediaImage({ messageId, mediaId, label }: { messageId: number; mediaId: string; label: string }) {
  const [url, setUrl] = useState<string | null>(null)
  const [failed, setFailed] = useState(false)
  useEffect(() => {
    let objectUrl: string | null = null
    let cancelled = false
    fetchMedia(messageId, mediaId)
      .then((blob) => {
        if (cancelled) return
        objectUrl = URL.createObjectURL(blob)
        setUrl(objectUrl)
      })
      .catch(() => !cancelled && setFailed(true))
    return () => {
      cancelled = true
      if (objectUrl) URL.revokeObjectURL(objectUrl)
    }
  }, [messageId, mediaId])
  if (url) return <ImageAttachment url={url} label={label} />
  return <ImagePlaceholder label={label} loading={!failed} />
}

function ImagePlaceholder({ label, loading }: { label: string; loading: boolean }) {
  return (
    <span className="flex h-24 w-48 max-w-full flex-col items-center justify-center gap-1 rounded-md border bg-muted px-2 text-xs text-muted-foreground" data-testid="image-placeholder">
      <ImageIcon className={cn('size-5', loading && 'animate-pulse')} />
      <span className="max-w-full truncate">{label}</span>
    </span>
  )
}

/** What a file is called in the chat: its name when known (our files, WhatsApp documents), else its kind. */
function fileLabel(a: Attachment, type: string, t: (key: string) => string): string {
  if (typeof a.filename === 'string' && a.filename) return a.filename
  const kinds: Record<string, string> = { image: t('kind.image'), video: t('kind.video'), audio: t('kind.audio'), file: t('kind.file'), document: t('kind.file') }
  return kinds[type] ?? (type || t('attachment'))
}

/**
 * A picture: while it loads, a plate with its name holds the place (so the chat does not look empty); if the link has
 * expired (Meta keeps them a few days), the plate stays with a link to try.
 */
function ImageAttachment({ url, label }: { url: string; label: string }) {
  const [state, setState] = useState<'loading' | 'loaded' | 'failed'>('loading')
  return (
    <a href={url} target="_blank" rel="noreferrer noopener" className="relative block w-fit">
      {state !== 'loaded' && <ImagePlaceholder label={label} loading={state === 'loading'} />}
      {state !== 'failed' && (
        <img
          src={url}
          alt={label}
          className={cn('max-h-60 max-w-full rounded-md', state === 'loading' && 'absolute inset-0 size-0 opacity-0')}
          referrerPolicy="no-referrer"
          onLoad={() => setState('loaded')}
          onError={() => setState('failed')}
        />
      )}
    </a>
  )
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
        const label = fileLabel(a, type, t)
        if (url && type === 'image') return <ImageAttachment key={i} url={url} label={label} />
        if (url && type === 'video') {
          return <video key={i} src={url} controls preload="metadata" className="max-h-60 max-w-full rounded-md" />
        }
        if (url && type === 'audio') return <audio key={i} src={url} controls preload="metadata" className="max-w-full" />
        if (url) {
          return (
            <a key={i} href={url} target="_blank" rel="noreferrer noopener" className="inline-flex max-w-full items-center gap-1.5 text-sm underline underline-offset-4">
              <FileText className="size-4 shrink-0" />
              <span className="truncate">{label}</span>
            </a>
          )
        }
        if (mediaId && message.id != null && type === 'image') {
          return <MediaImage key={i} messageId={message.id} mediaId={mediaId} label={label} />
        }
        if (mediaId && message.id != null) {
          return (
            <Button key={i} type="button" variant="outline" size="sm" className="max-w-full self-start" onClick={() => void openMedia(message.id!, mediaId, t('fileFailed'))}>
              {type === 'image' ? <ImageIcon /> : <FileText />}
              <span className="truncate">{label}</span>
            </Button>
          )
        }
        return (
          <span key={i} className="inline-flex items-center gap-1 text-sm text-muted-foreground">
            <Paperclip className="size-3.5" />
            {label}
          </span>
        )
      })}
    </div>
  )
}

/**
 * One message. Our reply shows how its sending went: sending (and, after a failed try, why and when the next one is),
 * sent, or not sent with Leads Hub's reason and «Надіслати ще раз».
 */
export function MessageBubble({
  message,
  time,
  onResend,
  resending,
  onReact,
  reacting,
  onQuote,
  read,
  source,
  onEdit,
  onDelete,
}: {
  message: InboxMessageResponse
  time: string
  /** The conversation's source: names the app a message sent outside TrackBox24 came from */
  source?: string
  onResend?: (id: number) => void
  resending?: boolean
  /** Our reaction to a client's message (null takes it back); none — no reaction button */
  onReact?: (messageId: number, emoji: string | null) => void
  reacting?: boolean
  /** Answer this client's message with a quote; none — no button */
  onQuote?: (message: InboxMessageResponse) => void
  /** The client has read it (our message) */
  read?: boolean
  /** Our reply gets new text (when it is changeable); none — no button */
  onEdit?: (messageId: number, text: string) => Promise<unknown>
  /** Ask to delete our reply (when it is changeable); none — no button */
  onDelete?: (message: InboxMessageResponse) => void
}) {
  const { t } = useTranslation('inbox')
  const out = message.direction === 'OUT'
  const failed = out && message.status === 'FAILED'
  const sending = out && message.status === 'SENDING'
  const deleted = message.deletedAt != null
  const changeable = out && message.changeable === true && message.id != null
  const [editing, setEditing] = useState(false)
  return (
    <div
      id={message.id != null ? `message-${message.id}` : undefined}
      className={cn('flex scroll-mt-4 flex-col', out ? 'items-end' : 'items-start')}
      data-testid={out ? `reply-${message.status ?? 'SENT'}` : undefined}
    >
      <div className={cn('group flex w-full items-center gap-1', out ? 'justify-end' : 'justify-start')}>
      {changeable && !editing && onDelete && (
        <Button
          type="button"
          size="icon-xs"
          variant="ghost"
          className={HOVER_ONLY}
          aria-label={t('conversation.delete')}
          title={t('conversation.delete')}
          onClick={() => onDelete(message)}
        >
          <Trash2 />
        </Button>
      )}
      {changeable && !editing && onEdit && (
        <Button
          type="button"
          size="icon-xs"
          variant="ghost"
          className={HOVER_ONLY}
          aria-label={t('conversation.edit')}
          title={t('conversation.edit')}
          onClick={() => setEditing(true)}
        >
          <Pencil />
        </Button>
      )}
      <div
        className={cn(
          'max-w-[85%] rounded-2xl px-3.5 py-2 text-sm shadow-xs',
          out ? 'rounded-br-sm bg-primary text-primary-foreground' : 'rounded-bl-sm border bg-card text-card-foreground',
          failed && 'bg-primary/60',
          sending && 'opacity-80',
          // deleted: still shown to the managers, faded and dashed
          deleted && (out ? 'bg-primary/45' : 'border-dashed bg-card/60 text-muted-foreground'),
        )}
        data-testid={deleted ? 'message-deleted' : undefined}
      >
        <QuoteBlock message={message} out={out} />
        {editing && onEdit ? (
          <EditBox
            initial={message.text ?? ''}
            onCancel={() => setEditing(false)}
            onSave={async (text) => {
              await onEdit(message.id!, text)
              setEditing(false)
            }}
          />
        ) : (
          message.text && <p className={cn('break-words whitespace-pre-wrap', deleted && 'line-through decoration-1 opacity-80')}>{message.text}</p>
        )}
        <Attachments message={message} />
        <p className={cn('mt-1 flex items-center justify-end gap-1 text-[11px]', out ? 'text-primary-foreground/70' : 'justify-start text-muted-foreground')}>
          {deleted && (
            <span className="inline-flex items-center gap-0.5 font-medium" title={t('conversation.deletedHint')}>
              <Trash2 className="size-3" />
              {t('conversation.deleted')} ·
            </span>
          )}
          {!deleted && message.editedAt && <span>{t('conversation.edited')} ·</span>}
          <span>
            {out && (message.sentByName || (message.sentById == null ? t(source === 'instagram' ? 'conversation.fromInstagram' : source === 'telegram' ? 'conversation.fromTelegram' : 'conversation.fromPage') : t('conversation.you')))}
            {out && ' · '}
            {time}
          </span>
          {out && !failed && !sending && read ? (
            <CheckCheck className="size-3" aria-label={t('delivery.read')} data-testid="read" />
          ) : (
            out && message.status === 'SENT' && <Check className="size-3" aria-label={t('delivery.SENT')} />
          )}
          {sending && <Clock className="size-3" aria-label={t('delivery.SENDING')} />}
        </p>
      </div>
      {!out && onQuote && message.id != null && (
        <Button
          type="button"
          size="icon-xs"
          variant="ghost"
          className={HOVER_ONLY}
          aria-label={t('conversation.quote')}
          title={t('conversation.quote')}
          onClick={() => onQuote(message)}
        >
          <Reply />
        </Button>
      )}
      {!out && onReact && message.id != null && (
        <ReactButton
          current={message.pageReaction}
          instagram={source === 'instagram'}
          disabled={reacting}
          onReact={(emoji) => onReact(message.id!, emoji)}
        />
      )}
      </div>
      <Reactions message={message} out={out} />
      {sending && (
        <p className="mt-1 max-w-[85%] text-right text-xs text-muted-foreground">
          {message.error
            ? t('delivery.retrying', { error: message.error, time: message.nextAttemptAt ? shortClock(message.nextAttemptAt) : '' })
            : t('delivery.SENDING')}
        </p>
      )}
      {failed && (
        <div className="mt-1 flex max-w-[85%] flex-wrap items-center justify-end gap-2 text-xs text-destructive">
          <CircleAlert className="size-3.5 shrink-0" />
          <span>{t('delivery.failed', { error: message.error ?? '' })}</span>
          {onResend && (
            <Button type="button" size="xs" variant="outline" disabled={resending} onClick={() => onResend(message.id!)}>
              <RotateCw />
              {t('delivery.resend')}
            </Button>
          )}
        </div>
      )}
    </div>
  )
}

/** Editing our reply in place: Enter saves, Esc cancels, ⌘/Ctrl+Enter — a new line (as in the reply box). */
function EditBox({ initial, onSave, onCancel }: { initial: string; onSave: (text: string) => Promise<void>; onCancel: () => void }) {
  const { t } = useTranslation('inbox')
  const [text, setText] = useState(initial)
  const [saving, setSaving] = useState(false)
  const area = useRef<HTMLTextAreaElement>(null)
  useEffect(() => {
    const el = area.current
    if (!el) return
    el.focus()
    el.setSelectionRange(el.value.length, el.value.length)
  }, [])
  const value = text.trim()
  const save = async () => {
    if (!value || saving) return
    if (value === initial.trim()) return onCancel()
    setSaving(true)
    try {
      await onSave(value)
    } finally {
      setSaving(false)
    }
  }
  return (
    <div className="flex min-w-60 flex-col gap-1.5">
      <textarea
        ref={area}
        value={text}
        maxLength={1000}
        rows={Math.min(6, Math.max(2, text.split('\n').length))}
        disabled={saving}
        onChange={(e) => setText(e.target.value)}
        onKeyDown={(e) => {
          if (e.nativeEvent.isComposing) return
          if (e.key === 'Escape') {
            e.preventDefault()
            onCancel()
          } else if (e.key === 'Enter' && !e.shiftKey && !e.metaKey && !e.ctrlKey) {
            e.preventDefault()
            void save()
          }
        }}
        className="w-full resize-none rounded-md bg-primary-foreground/10 px-2 py-1 text-sm text-primary-foreground outline-none placeholder:text-primary-foreground/60 focus-visible:ring-2 focus-visible:ring-primary-foreground/50"
        aria-label={t('conversation.edit')}
      />
      <div className="flex items-center justify-end gap-1.5">
        <span className="mr-auto text-[11px] text-primary-foreground/70">{t('conversation.editHint')}</span>
        <Button type="button" size="xs" variant="ghost" className="text-primary-foreground hover:bg-primary-foreground/15 hover:text-primary-foreground" disabled={saving} onClick={onCancel}>
          {t('conversation.cancelEdit')}
        </Button>
        <Button type="button" size="xs" variant="secondary" disabled={saving || !value} onClick={() => void save()}>
          {t('conversation.save')}
        </Button>
      </div>
    </div>
  )
}

/** A message action shown on hover (always on touch screens). */
const HOVER_ONLY =
  'opacity-0 transition-opacity group-hover:opacity-100 focus-visible:opacity-100 data-[popup-open]:opacity-100 [@media(hover:none)]:opacity-100'

/** The message this one answers, at the top of the bubble; a click scrolls to it. A story reply — a link to the story. */
function QuoteBlock({ message, out }: { message: InboxMessageResponse; out: boolean }) {
  const { t } = useTranslation('inbox')
  const q = message.replyTo
  const frame = cn(
    'mb-1.5 block w-full rounded-md border-l-2 px-2 py-1 text-left text-xs',
    out ? 'border-primary-foreground/60 bg-primary-foreground/15' : 'border-primary/60 bg-muted',
  )
  if (q?.id != null) {
    return (
      <button type="button" className={cn(frame, 'cursor-pointer hover:opacity-80')} onClick={() => jumpTo(q.id!)} data-testid="quote">
        <span className="block font-medium">{t(q.direction === 'OUT' ? 'conversation.quoteYou' : 'conversation.quoteClient')}</span>
        <span className="line-clamp-2 break-words opacity-80">{quoteText(q, t('conversation.quoteAttachment'))}</span>
      </button>
    )
  }
  if (message.replyToStoryUrl) {
    return (
      <a className={cn(frame, 'underline-offset-2 hover:underline')} href={message.replyToStoryUrl} target="_blank" rel="noopener noreferrer">
        {t('conversation.storyReply')}
      </a>
    )
  }
  return null
}

function jumpTo(id: number) {
  const el = document.getElementById(`message-${id}`)
  if (!el) return
  el.scrollIntoView({ behavior: 'smooth', block: 'center' })
  el.animate([{ backgroundColor: 'color-mix(in oklab, var(--primary) 15%, transparent)' }, { backgroundColor: 'transparent' }], {
    duration: 1200,
  })
}

/** What the manager can react with; Instagram takes only a heart. */
const REACTIONS = ['👍', '❤️', '😂', '😮', '😢', '🙏']
const HEART = '❤️'

/**
 * Our reaction to a client's message: shown on hover beside the bubble. Instagram — one heart to toggle; others — a
 * choice of emoji, the current one takes it back.
 */
function ReactButton({
  current,
  instagram,
  disabled,
  onReact,
}: {
  current?: string
  instagram: boolean
  disabled?: boolean
  onReact: (emoji: string | null) => void
}) {
  const { t } = useTranslation('inbox')
  const hidden = HOVER_ONLY
  if (instagram) {
    const on = !!current
    return (
      <Button
        type="button"
        size="icon-xs"
        variant="ghost"
        className={hidden}
        disabled={disabled}
        aria-pressed={on}
        aria-label={on ? t('conversation.unreact') : t('conversation.react')}
        title={on ? t('conversation.unreact') : t('conversation.react')}
        onClick={() => onReact(on ? null : HEART)}
      >
        {/* our heart is already under the message: the button only offers to take it back */}
        {on ? <HeartOff /> : <SmilePlus />}
      </Button>
    )
  }
  return (
    <Popover>
      <PopoverTrigger
        render={
          <Button
            type="button"
            size="icon-xs"
            variant="ghost"
            className={hidden}
            disabled={disabled}
            aria-label={t('conversation.react')}
            title={t('conversation.react')}
          />
        }
      >
        <SmilePlus />
      </PopoverTrigger>
      <PopoverContent side="top" className="w-auto flex-row gap-1 p-1.5">
        {REACTIONS.map((emoji) => (
          <Button
            key={emoji}
            type="button"
            size="icon-sm"
            variant={current === emoji ? 'secondary' : 'ghost'}
            className="text-lg"
            aria-pressed={current === emoji}
            aria-label={current === emoji ? t('conversation.unreact') : emoji}
            onClick={() => onReact(current === emoji ? null : emoji)}
          >
            {emoji}
          </Button>
        ))}
      </PopoverContent>
    </Popover>
  )
}

/** Reactions to a message, as in the messenger: under the bubble's edge — the client's and the Page's own. */
function Reactions({ message, out }: { message: InboxMessageResponse; out: boolean }) {
  const { t } = useTranslation('inbox')
  const items = [
    message.clientReaction && { emoji: message.clientReaction, label: t('conversation.clientReaction', { emoji: message.clientReaction }) },
    message.pageReaction && { emoji: message.pageReaction, label: t('conversation.pageReaction', { emoji: message.pageReaction }) },
  ].filter((r): r is { emoji: string; label: string } => !!r)
  if (!items.length) return null
  return (
    <div className={cn('relative z-10 -mt-2 flex gap-1', out ? 'mr-2' : 'ml-2')} data-testid="reactions">
      {items.map((r) => (
        <span
          key={r.label}
          role="img"
          aria-label={r.label}
          title={r.label}
          className="rounded-full border bg-background px-1.5 py-0.5 text-sm leading-none shadow-xs"
        >
          {r.emoji}
        </span>
      ))}
    </div>
  )
}

function shortClock(iso: string) {
  return new Date(iso).toLocaleTimeString('uk-UA', { hour: '2-digit', minute: '2-digit' })
}
