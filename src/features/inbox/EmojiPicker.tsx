import { Smile } from 'lucide-react'
import { useTranslation } from 'react-i18next'
import { Button } from '@/components/ui/button'
import { Popover, PopoverContent, PopoverTrigger } from '@/components/ui/popover'

// The emoji an operator reaches for in a chat with a client: no full catalogue, no data to download.
const EMOJI = [
  '👍', '🙏', '😊', '🙂', '😉', '😀', '😁', '😅',
  '🤝', '👋', '👌', '💪', '🙌', '👀', '🤔', '😔',
  '❤️', '🔥', '⭐', '🎉', '✅', '❌', '⚠️', '❗',
  '❓', '📦', '🚚', '🚐', '🏠', '📍', '🗺️', '🧳',
  '📅', '⏰', '💰', '💳', '🧾', '📞', '📱', '✉️',
  '📝', '📷', '🔑', '🇺🇦', '🇵🇱', '🇩🇪', '🇪🇺', '➡️',
]

/** A button that opens a grid of emoji; picking one calls onPick and leaves the grid open for the next. */
export function EmojiPicker({ onPick, disabled }: { onPick: (emoji: string) => void; disabled?: boolean }) {
  const { t } = useTranslation('inbox')
  return (
    <Popover>
      <PopoverTrigger
        render={
          <Button type="button" variant="ghost" size="icon" disabled={disabled} aria-label={t('reply.emoji')} title={t('reply.emoji')} />
        }
      >
        <Smile />
      </PopoverTrigger>
      <PopoverContent side="top" align="start" className="w-auto p-2" data-testid="emoji-picker">
        <div className="grid grid-cols-8 gap-0.5" role="group" aria-label={t('reply.emoji')}>
          {EMOJI.map((emoji) => (
            <button
              key={emoji}
              type="button"
              className="flex size-9 items-center justify-center rounded-md text-xl hover:bg-accent focus-visible:bg-accent focus-visible:outline-2 focus-visible:outline-ring"
              onClick={() => onPick(emoji)}
            >
              {emoji}
            </button>
          ))}
        </div>
      </PopoverContent>
    </Popover>
  )
}
