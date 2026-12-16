import { ArrowLeft, Boxes, CircleAlert, FileText, Image as ImageIcon, Package, Paperclip, Phone, Send, X } from 'lucide-react'
import { useEffect, useRef, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { toast } from 'sonner'
import { Link } from 'react-router'
import { ConfirmDialog } from '@/components/common/ConfirmDialog'
import { LinkButton } from '@/components/common/LinkButton'
import { Alert, AlertDescription } from '@/components/ui/alert'
import { Button } from '@/components/ui/button'
import { Card, CardContent, CardHeader } from '@/components/ui/card'
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select'
import { Skeleton } from '@/components/ui/skeleton'
import { Textarea } from '@/components/ui/textarea'
import { useAccess } from '@/features/auth/access'
import { useCurrentCompany } from '@/features/companies/queries'
import { isApiError, showApiError } from '@/lib/api/problem'
import type { ConversationResponse, InboxMessageResponse, InboxStatus } from '@/lib/api/types'
import { formatPhone } from '@/lib/format'
import { NotFoundPage } from '@/routes/ErrorPages'
import { ClientAvatar } from './ClientAvatar'
import { contactTitle, INBOX_STATUSES, quoteText, shortTime } from './inbox'
import { EmojiPicker } from './EmojiPicker'
import { InboxStatusBadge, MessageBubble } from './parts'
import { useAssignConversation, useConversation, useDeleteReply, useEditReply, useInboxTeam, useReact, useReply, useReplyWithFile, useResend, useSetInboxStatus } from './queries'

const MAX_REPLY = 1000
const NOBODY = '__nobody__'

export function ConversationView({ id, backTo }: { id: number; backTo: string }) {
  const { t } = useTranslation(['inbox', 'common'])
  const access = useAccess()
  const query = useConversation(id)
  // a manager or a representative answers (moves or not); the viewer and the admin only look
  const canAct = access.canAnswerInbox
  const team = useInboxTeam(canAct)
  const setStatus = useSetInboxStatus(id)
  const assign = useAssignConversation(id)
  const resend = useResend(id)
  const react = useReact(id)
  const editReply = useEditReply(id)
  const deleteReply = useDeleteReply(id)
  // our reply the operator asked to delete: confirmed in a dialog
  const [deleting, setDeleting] = useState<InboxMessageResponse | null>(null)
  // the client's message the next reply quotes; kept with its conversation, so another one starts without
  const [quote, setQuote] = useState<{ conversation: number; message: InboxMessageResponse } | null>(null)
  const quoting = quote?.conversation === id ? quote.message : null
  const feed = useRef<HTMLDivElement>(null)
  const feedContent = useRef<HTMLDivElement>(null)
  // whether the operator is at the newest message: then a new one, or a resize, keeps them there
  const atBottom = useRef(true)
  const count = query.data?.messages?.length ?? 0
  const loaded = query.data != null

  useEffect(() => {
    const el = feed.current
    if (!el) return
    el.scrollTop = el.scrollHeight
    atBottom.current = true
  }, [id, count, loaded])

  useEffect(() => {
    const el = feed.current
    if (!el) return
    // the page measures its height after this view first renders, the reply box grows, and pictures load after the
    // first scroll (Telegram's come through the server, later than the rest): stay at the bottom
    const observer = new ResizeObserver(() => {
      if (atBottom.current) el.scrollTop = el.scrollHeight
    })
    observer.observe(el)
    if (feedContent.current) observer.observe(feedContent.current)
    return () => observer.disconnect()
  }, [loaded])

  if (query.isPending) return <Skeleton className="h-96 w-full" />
  if (query.isError || !query.data) return <NotFoundPage />
  const c = query.data

  const onStatus = async (value: string | null) => {
    if (!value || value === c.status) return
    try {
      await setStatus.mutateAsync(value as InboxStatus)
    } catch (e) {
      showApiError(e)
    }
  }
  const onAssign = async (value: string | null) => {
    const userId = value == null || value === NOBODY ? null : Number(value)
    if (userId === (c.assigneeId ?? null)) return
    try {
      await assign.mutateAsync(userId)
    } catch (e) {
      showApiError(e)
    }
  }

  return (
    <Card className="flex h-full flex-col gap-0 py-0">
      <CardHeader className="flex shrink-0 flex-col gap-3 border-b py-4">
        <div className="flex w-full items-start gap-3">
          <LinkButton variant="ghost" size="icon" className="lg:hidden" to={backTo} aria-label={t('inbox:conversation.back')}>
            <ArrowLeft />
          </LinkButton>
          <ClientAvatar conversation={c} className="size-11" />
          <div className="flex min-w-0 flex-1 flex-col">
            <h2 className="truncate text-lg font-semibold" data-testid="conversation-title">
              {contactTitle(c, t('inbox:unknownContact'))}
            </h2>
            <p className="text-sm text-muted-foreground">
              {c.source ? t(`inbox:source.${c.source}`, { defaultValue: c.source }) : null}
              {c.accountName && ` → ${c.accountName}`}
            </p>
          </div>
          <InboxStatusBadge status={c.status} />
        </div>
        <ContactLine conversation={c} />
        <div className="flex flex-wrap items-center gap-2">
          {canAct ? (
            <>
              <Select value={c.status} onValueChange={onStatus}>
                <SelectTrigger size="sm" className="w-40" aria-label={t('inbox:conversation.status')}>
                  <SelectValue>{c.status ? t(`inbox:status.${c.status}`) : ''}</SelectValue>
                </SelectTrigger>
                <SelectContent>
                  {INBOX_STATUSES.map((s) => (
                    <SelectItem key={s} value={s}>
                      {t(`inbox:status.${s}`)}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
              <Select value={c.assigneeId != null ? String(c.assigneeId) : NOBODY} onValueChange={onAssign}>
                <SelectTrigger size="sm" className="w-52" aria-label={t('inbox:conversation.assignee')}>
                  <SelectValue>{c.assigneeName ?? t('inbox:conversation.nobody')}</SelectValue>
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value={NOBODY}>{t('inbox:conversation.nobody')}</SelectItem>
                  {(team.data ?? []).map((u) => (
                    <SelectItem key={u.id} value={String(u.id)}>
                      {u.name}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
              <MakeActions conversation={c} />
            </>
          ) : (
            <span className="text-sm text-muted-foreground">
              {t('inbox:conversation.assignee')}: {c.assigneeName ?? t('inbox:conversation.nobody')}
              {c.parcelId != null && c.parcelCode && (
                <>
                  {' · '}
                  <Link className="underline underline-offset-4" to={`/${c.parcelKind === 'MOVE' ? 'moves' : 'parcels'}/${c.parcelId}`}>
                    {t(c.parcelKind === 'MOVE' ? 'inbox:conversation.moveLinked' : 'inbox:conversation.parcelLinked', { code: c.parcelCode })}
                  </Link>
                </>
              )}
            </span>
          )}
        </div>
      </CardHeader>

      <CardContent
        ref={feed}
        onScroll={(e) => {
          const el = e.currentTarget
          atBottom.current = el.scrollHeight - el.scrollTop - el.clientHeight < 40
        }}
        className="flex min-h-0 flex-1 flex-col overflow-y-auto bg-muted/30 py-4"
      >
        <div ref={feedContent} className="flex flex-col gap-3">
          {/* a lead is its form: the answers in a card, not repeated as a message */}
          {c.lead && <LeadFields conversation={c} />}
          {(c.lead ? (c.messages ?? []).filter((m) => m.direction === 'OUT') : (c.messages ?? [])).map((m) => (
            <MessageBubble
              key={m.id}
              message={m}
              source={c.source}
              time={shortTime(m.sentAt)}
              onResend={canAct ? (messageId) => resend.mutate(messageId, { onError: showApiError }) : undefined}
              resending={resend.isPending}
              onReact={canAct && !c.lead ? (messageId, emoji) => react.mutate({ messageId, emoji }, { onError: showApiError }) : undefined}
              reacting={react.isPending}
              onQuote={canAct && !c.lead ? (message) => setQuote({ conversation: id, message }) : undefined}
              read={c.clientReadAt != null && m.sentAt != null && Date.parse(m.sentAt) <= Date.parse(c.clientReadAt)}
              onEdit={
                canAct
                  ? (messageId, text) =>
                      editReply.mutateAsync({ messageId, text }).then(
                        () => toast.success(t('inbox:conversation.edited_toast')),
                        (e: unknown) => {
                          showApiError(e)
                          throw e
                        },
                      )
                  : undefined
              }
              onDelete={canAct ? setDeleting : undefined}
            />
          ))}
        </div>
      </CardContent>

      <div className="shrink-0 border-t p-4">
        {c.lead ? (
          <p className="flex items-center gap-2 text-sm text-muted-foreground">
            <Phone className="size-4" />
            {t('inbox:reply.leadHint')}
            {c.contactPhone && (
              <a className="font-medium text-foreground underline underline-offset-4" href={`tel:${c.contactPhone.replace(/[^\d+]/g, '')}`}>
                {formatPhone(c.contactPhone)}
              </a>
            )}
          </p>
        ) : canAct ? (
          <ReplyBox key={id} id={id} quoting={quoting} onClearQuote={() => setQuote(null)} />
        ) : (
          <p className="text-sm text-muted-foreground">{t('inbox:conversation.readOnly')}</p>
        )}
      </div>
      <ConfirmDialog
        open={deleting != null}
        onOpenChange={(open) => !open && setDeleting(null)}
        title={t('inbox:conversation.deleteTitle')}
        description={t('inbox:conversation.deleteDescription')}
        confirmLabel={t('inbox:conversation.delete')}
        destructive
        pending={deleteReply.isPending}
        onConfirm={() =>
          deleting?.id != null &&
          deleteReply.mutate(deleting.id, {
            onSuccess: () => {
              setDeleting(null)
              toast.success(t('inbox:conversation.deleted_toast'))
            },
            onError: showApiError,
          })
        }
      />
    </Card>
  )
}

function ContactLine({ conversation: c }: { conversation: ConversationResponse }) {
  const { t } = useTranslation('inbox')
  const items: [string, string][] = []
  if (c.contactUsername) items.push([t('conversation.username'), `@${c.contactUsername}`])
  if (c.contactPhone) items.push([t('conversation.phone'), formatPhone(c.contactPhone)])
  if (c.contactEmail) items.push([t('conversation.email'), c.contactEmail])
  if (items.length === 0) return null
  return (
    <dl className="flex flex-wrap gap-x-5 gap-y-1 text-sm">
      {items.map(([label, value]) => (
        <div key={label} className="flex gap-1.5">
          <dt className="text-muted-foreground">{label}:</dt>
          <dd className="font-medium">{value}</dd>
        </div>
      ))}
    </dl>
  )
}

function LeadFields({ conversation: c }: { conversation: ConversationResponse }) {
  const { t } = useTranslation('inbox')
  const fields = Object.entries(c.leadFields ?? {})
  const meta: [string, string | undefined][] = [
    [t('conversation.leadForm'), c.leadFormName],
    [t('conversation.ad'), [c.leadAdName, c.leadAdsetName].filter(Boolean).join(' · ') || undefined],
    [t('conversation.campaign'), c.leadCampaignName],
  ]
  return (
    <div className="rounded-xl border bg-card p-4 text-sm" data-testid="lead-fields">
      <p className="mb-2 flex items-center justify-between gap-2 font-medium">
        {t('conversation.leadFields')}
        <span className="text-xs font-normal text-muted-foreground">{shortTime(c.createdAt)}</span>
      </p>
      <dl className="grid gap-x-4 gap-y-1 sm:grid-cols-[auto_1fr]">
        {fields.map(([k, v]) => (
          <div key={k} className="contents">
            <dt className="text-muted-foreground">{k}</dt>
            <dd className="break-words">{Array.isArray(v) ? v.join(', ') : String(v ?? '')}</dd>
          </div>
        ))}
        {meta
          .filter(([, v]) => v)
          .map(([k, v]) => (
            <div key={k} className="contents">
              <dt className="text-muted-foreground">{k}</dt>
              <dd className="break-words">{v}</dd>
            </div>
          ))}
      </dl>
    </div>
  )
}

/** «Оформити переїзд»: the move form, filled from the conversation; or the move already made from it. */
/** «Оформити посилку» / «Оформити переїзд» — each with its module; once made, a link to it. */
function MakeActions({ conversation: c }: { conversation: ConversationResponse }) {
  const { t } = useTranslation('inbox')
  // making one follows the usual rules: parcels — whoever has the company's pages, moves — whoever edits moves
  const { movesEnabled, canEditMoves, hasCompanyAccess } = useAccess()
  const parcelsEnabled = useCurrentCompany().data?.parcelsEnabled !== false && hasCompanyAccess
  const canMove = movesEnabled && canEditMoves
  if (c.parcelId != null) {
    const label = t(c.parcelKind === 'MOVE' ? 'conversation.moveLinked' : 'conversation.parcelLinked', { code: c.parcelCode ?? c.parcelId })
    // a representative with only «Вхідні» on the web cannot open it here
    if (!hasCompanyAccess) return <span className="text-sm text-muted-foreground">{label}</span>
    return (
      <LinkButton variant="outline" size="sm" to={`/${c.parcelKind === 'MOVE' ? 'moves' : 'parcels'}/${c.parcelId}`}>
        {c.parcelKind === 'MOVE' ? <Boxes /> : <Package />}
        {t(c.parcelKind === 'MOVE' ? 'conversation.moveLinked' : 'conversation.parcelLinked', { code: c.parcelCode ?? c.parcelId })}
      </LinkButton>
    )
  }
  return (
    <>
      {parcelsEnabled && (
        <LinkButton size="sm" variant={canMove ? 'outline' : 'default'} to={`/parcels/new?fromInbox=${c.id}`} data-testid="inbox-make-parcel">
          <Package />
          {t('conversation.parcel')}
        </LinkButton>
      )}
      {canMove && (
        <LinkButton size="sm" to={`/moves/new?fromInbox=${c.id}`} data-testid="inbox-make-move">
          <Boxes />
          {t('conversation.move')}
        </LinkButton>
      )}
    </>
  )
}

/** Messenger, Instagram and WhatsApp take a file up to 25 MB; a photo is reduced on the server, so it may be bigger. */
const MAX_FILE_BYTES = 25 * 1024 * 1024
const FILE_TYPES = 'image/*,video/mp4,video/3gpp,audio/*,.pdf,.doc,.docx,.xls,.xlsx,.ppt,.pptx,.txt,.csv'

function fileSize(bytes: number): string {
  if (bytes < 1024 * 1024) return `${Math.max(1, Math.round(bytes / 1024))} КБ`
  return `${(bytes / 1024 / 1024).toFixed(1)} МБ`
}

function ReplyBox({
  id,
  quoting,
  onClearQuote,
}: {
  id: number
  quoting: InboxMessageResponse | null
  onClearQuote: () => void
}) {
  const { t } = useTranslation('inbox')
  const reply = useReply(id)
  const replyFile = useReplyWithFile(id)
  const pending = reply.isPending || replyFile.isPending
  const [text, setText] = useState('')
  const [file, setFile] = useState<File | null>(null)
  const picker = useRef<HTMLInputElement>(null)
  const [error, setError] = useState<string>()
  const box = useRef<HTMLTextAreaElement>(null)
  // Where the caret was: the emoji grid takes the focus, the textarea keeps its selection
  const caret = useRef<{ start: number; end: number } | null>(null)

  // «Відповісти з цитатою»: straight to typing, the caret at the end of what is written
  const quotingId = quoting?.id
  useEffect(() => {
    const el = box.current
    if (quotingId == null || !el) return
    el.focus()
    el.setSelectionRange(el.value.length, el.value.length)
  }, [quotingId])

  const insertEmoji = (emoji: string) => {
    const el = box.current
    const { start, end } = caret.current ?? { start: text.length, end: text.length }
    if (text.length - (end - start) + emoji.length > MAX_REPLY) return
    const next = text.slice(0, start) + emoji + text.slice(end)
    const at = start + emoji.length
    setText(next)
    caret.current = { start: at, end: at }
    requestAnimationFrame(() => el?.setSelectionRange(at, at))
  }
  const rememberCaret = () => {
    const el = box.current
    if (el) caret.current = { start: el.selectionStart, end: el.selectionEnd }
  }

  const pickFile = (picked: File | undefined) => {
    if (!picked) return
    if (picked.size > MAX_FILE_BYTES) {
      setError(t('reply.fileTooBig'))
      return
    }
    setError(undefined)
    setFile(picked)
  }

  const send = async () => {
    const value = text.trim()
    if ((!value && !file) || pending) return
    setError(undefined)
    try {
      if (file) await replyFile.mutateAsync({ file, text: value, replyToMessageId: quoting?.id })
      else await reply.mutateAsync({ text: value, replyToMessageId: quoting?.id })
      setText('')
      setFile(null)
      onClearQuote()
    } catch (e) {
      // Leads Hub's refusal (the 24-hour window of Meta and the like) stays in sight above the box
      if (isApiError(e) && (e.status === 409 || e.status === 400 || e.status === 502 || e.status === 503)) setError(e.detail ?? e.title)
      else showApiError(e)
    }
  }

  return (
    <div className="flex flex-col gap-2">
      {error && (
        <Alert variant="destructive" data-testid="reply-error">
          <CircleAlert />
          <AlertDescription>
            <span>{error}</span>
            <span className="block text-xs">{t('reply.windowHint')}</span>
          </AlertDescription>
        </Alert>
      )}
      {quoting && (
        <div className="flex items-start gap-2 rounded-md border-l-2 border-primary/60 bg-muted px-2.5 py-1.5 text-xs" data-testid="quoting">
          <div className="min-w-0 flex-1">
            <span className="font-medium">{t('reply.quoting')}</span>
            <span className="line-clamp-2 break-words text-muted-foreground">{quoteText({ text: quoting.text, attachments: (quoting.attachments?.length ?? 0) > 0 }, t('conversation.quoteAttachment'))}</span>
          </div>
          <Button type="button" size="icon-xs" variant="ghost" aria-label={t('reply.cancelQuote')} title={t('reply.cancelQuote')} onClick={onClearQuote}>
            <X />
          </Button>
        </div>
      )}
      {file && (
        <div className="flex items-center gap-2 rounded-md border bg-muted px-2.5 py-1.5 text-sm" data-testid="reply-file">
          {file.type.startsWith('image/') ? <ImageIcon className="size-4 shrink-0" /> : <FileText className="size-4 shrink-0" />}
          <span className="min-w-0 flex-1 truncate">{file.name}</span>
          <span className="shrink-0 text-xs text-muted-foreground">{fileSize(file.size)}</span>
          {replyFile.isPending ? (
            <span className="shrink-0 text-xs text-muted-foreground">{t('reply.uploading')}</span>
          ) : (
            <Button type="button" size="icon-xs" variant="ghost" aria-label={t('reply.removeFile')} title={t('reply.removeFile')} onClick={() => setFile(null)}>
              <X />
            </Button>
          )}
        </div>
      )}
      <input
        ref={picker}
        type="file"
        className="hidden"
        accept={FILE_TYPES}
        onChange={(e) => {
          pickFile(e.target.files?.[0])
          e.target.value = ''
        }}
      />
      <Textarea
        ref={box}
        onPaste={(e) => {
          const pasted = e.clipboardData.files[0]
          if (pasted) {
            e.preventDefault()
            pickFile(pasted)
          }
        }}
        value={text}
        onSelect={rememberCaret}
        onBlur={rememberCaret}
        rows={3}
        maxLength={MAX_REPLY}
        placeholder={t('reply.placeholder')}
        aria-label={t('reply.placeholder')}
        onChange={(e) => {
          setText(e.target.value)
          caret.current = { start: e.target.selectionStart, end: e.target.selectionEnd }
        }}
        onKeyDown={(e) => {
          // Enter sends; Cmd/Ctrl+Enter (and Shift+Enter) start a new line. Not while an input method is composing a word.
          if (e.key !== 'Enter' || e.nativeEvent.isComposing) return
          if (e.metaKey || e.ctrlKey) {
            e.preventDefault()
            const el = e.currentTarget
            const { selectionStart: start, selectionEnd: end } = el
            if (text.length - (end - start) + 1 > MAX_REPLY) return
            const next = text.slice(0, start) + '\n' + text.slice(end)
            setText(next)
            caret.current = { start: start + 1, end: start + 1 }
            requestAnimationFrame(() => el.setSelectionRange(start + 1, start + 1))
            return
          }
          if (e.shiftKey || e.altKey) return
          e.preventDefault()
          void send()
        }}
      />
      <div className="flex items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          <EmojiPicker onPick={insertEmoji} disabled={pending} />
          <Button type="button" size="icon-sm" variant="ghost" aria-label={t('reply.attach')} title={t('reply.attach')} disabled={pending} onClick={() => picker.current?.click()}>
            <Paperclip />
          </Button>
          <span className="text-xs text-muted-foreground">{t('reply.limit', { count: text.length })}</span>
        </div>
        <Button type="button" onClick={() => void send()} disabled={(!text.trim() && !file) || pending}>
          <Send />
          {t('reply.send')}
        </Button>
      </div>
    </div>
  )
}
