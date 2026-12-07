import { Gift } from 'lucide-react'
import { useSyncExternalStore } from 'react'
import { useTranslation } from 'react-i18next'
import { Button } from '@/components/ui/button'
import { cn } from '@/lib/utils'

const KEY = 'tb24.holiday'

/** The holiday season: from the 1st of December to the Old New Year (14 January), by the viewer's own clock. */
export function isHolidaySeason(now = new Date()) {
  const month = now.getMonth()
  return month === 11 || (month === 0 && now.getDate() <= 14)
}

const listeners = new Set<() => void>()
const readOff = () => {
  try {
    return localStorage.getItem(KEY) === 'off'
  } catch {
    return false
  }
}
const subscribe = (fn: () => void) => {
  listeners.add(fn)
  return () => listeners.delete(fn)
}

/**
 * Whether the holiday decorations are shown: in season only, and in the cabinet the user may turn them off (remembered
 * per browser). The public pages ({@code optional = false}) always show them in season.
 */
export function useHoliday(optional = true) {
  const off = useSyncExternalStore(subscribe, readOff, () => false)
  return isHolidaySeason() && !(optional && off)
}

/** The cabinet's switch for the decorations, next to the light / dark one; out of season it is not there at all. */
export function HolidayToggle() {
  const { t } = useTranslation()
  const on = useHoliday()
  if (!isHolidaySeason()) return null
  const flip = () => {
    try {
      localStorage.setItem(KEY, on ? 'off' : 'on')
    } catch {
      // private mode: nothing to remember the choice in
    }
    listeners.forEach((fn) => fn())
  }
  const label = t(on ? 'theme.holidayOff' : 'theme.holidayOn')
  return (
    <Button variant="ghost" size="icon-sm" onClick={flip} aria-label={label} title={label} aria-pressed={on}>
      <Gift className={cn(on && 'text-brand')} />
    </Button>
  )
}

/** The sleigh with parcels: the whole snowy scene, or just the sleigh and reindeer for narrow places. */
export function Sleigh({ small = false, className }: { small?: boolean; className?: string }) {
  return (
    <img
      src={small ? '/holiday/sleigh-small.webp' : '/holiday/sleigh.webp'}
      alt=""
      aria-hidden
      draggable={false}
      width={small ? 560 : 1600}
      height={small ? 183 : 400}
      className={cn('sleigh-in pointer-events-none h-auto select-none', small && 'mask-x-from-85% mask-x-to-100%', className)}
    />
  )
}
