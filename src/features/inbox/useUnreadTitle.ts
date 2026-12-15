import { useEffect } from 'react'

const PREFIX = /^\(\d+\) /
const BLINK_MS = 1200

/** The tab's title without our counter, whatever page set it. */
function plain(title: string) {
  return title.replace(PREFIX, '')
}

/**
 * Unread client messages in the browser tab: «(3) TrackBox24…». While the tab is in the background the title blinks
 * between that and «💬 3 нових повідомлення», so the tab catches the eye; looked at, it stays still.
 */
export function useUnreadTitle(count: number, blinkText: (count: number) => string) {
  useEffect(() => {
    let base = plain(document.title)
    if (count <= 0) {
      document.title = base
      return
    }
    let alt = false
    const show = () => {
      // another page may have changed the title meanwhile
      if (!alt && !document.title.startsWith('💬')) base = plain(document.title)
      document.title = alt ? blinkText(count) : `(${count}) ${base}`
    }
    show()
    const timer = window.setInterval(() => {
      alt = document.hidden ? !alt : false
      show()
    }, BLINK_MS)
    const onVisible = () => {
      alt = false
      show()
    }
    document.addEventListener('visibilitychange', onVisible)
    return () => {
      window.clearInterval(timer)
      document.removeEventListener('visibilitychange', onVisible)
      document.title = base
    }
  }, [count, blinkText])
}
