import { cn } from 'cn'
import { User } from 'lucide-react'
import { useState } from 'react'
import { ChannelIcon } from '@/features/channels/channel'
import type { ConversationResponse } from '@/lib/api/types'

type Props = {
  conversation: Pick<ConversationResponse, 'channel' | 'contactName' | 'contactUsername' | 'contactAvatarUrl'>
  /** size-10 in the list, size-11 in the conversation's header */
  className?: string
}

/** The client's picture (or initials), with the source's mark in the corner: Instagram, Telegram, WhatsApp… */
export function ClientAvatar({ conversation: c, className }: Props) {
  const [broken, setBroken] = useState<string | undefined>()
  const url = c.contactAvatarUrl && c.contactAvatarUrl !== broken ? c.contactAvatarUrl : undefined
  const initials = initialsOf(c.contactName ?? c.contactUsername)
  return (
    <span className={cn('relative inline-flex size-10 shrink-0', className)}>
      {url ? (
        <img
          src={url}
          alt=""
          loading="lazy"
          referrerPolicy="no-referrer"
          className="size-full rounded-full bg-muted object-cover"
          onError={() => setBroken(url)}
        />
      ) : (
        <span className="inline-flex size-full items-center justify-center rounded-full bg-muted text-sm font-medium text-muted-foreground">
          {initials || <User className="size-1/2" />}
        </span>
      )}
      {c.channel && (
        <ChannelIcon channel={c.channel} className="absolute -right-0.5 -bottom-0.5 size-4.5 text-[7px] ring-2 ring-card" />
      )}
    </span>
  )
}

/** «Олена Коваль» → «ОК», «olena» → «O»; no letters (a phone number) → none. */
function initialsOf(name: string | null | undefined): string {
  const words = (name ?? '').split(/\s+/).map((w) => w.replace(/[^\p{L}]/gu, '')).filter(Boolean)
  return words
    .slice(0, 2)
    .map((w) => w[0]!.toUpperCase())
    .join('')
}
