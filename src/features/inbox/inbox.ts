import { format, isToday, parseISO } from 'date-fns'
import { uk } from 'date-fns/locale'
import type { ConversationResponse, InboxStatus } from '@/lib/api/types'
import { formatPhone } from '@/lib/format'

export const INBOX_STATUSES: InboxStatus[] = ['NEW', 'IN_PROGRESS', 'DONE', 'REJECTED']
export const ACTIVE_STATUSES: InboxStatus[] = ['NEW', 'IN_PROGRESS']

/** Name, else the nick, else the phone: who wrote. */
export function contactTitle(c: Pick<ConversationResponse, 'contactName' | 'contactUsername' | 'contactPhone'>, fallback: string): string {
  if (c.contactName) return c.contactName
  if (c.contactUsername) return `@${c.contactUsername}`
  if (c.contactPhone) return formatPhone(c.contactPhone)
  return fallback
}

/** «14:05» today, «03.12 14:05» before. */
export function shortTime(iso?: string): string {
  if (!iso) return ''
  const d = parseISO(iso)
  return format(d, isToday(d) ? 'HH:mm' : 'dd.MM HH:mm', { locale: uk })
}

/** A quoted message in one line: its text, or that it is an attachment. */
export function quoteText(q: { text?: string; attachments?: boolean }, attachment: string) {
  return q.text || (q.attachments ? `📎 ${attachment}` : '…')
}
