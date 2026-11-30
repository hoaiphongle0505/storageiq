import { activeMessages } from '../lib/format'
import { useT } from '../lib/use-t'

/**
 * The text of a running download. The percent shown steps in tens (0, 10, 20 … 100), so a
 * polite live region does not announce every tick; the bar itself is exact.
 */
// Callers must call useT() so they re-render on a language change; this reads the active catalogue.
export function downloadingText(version: string, percent: number): string {
  const step = percent >= 100 ? 100 : Math.floor(percent / 10) * 10
  return activeMessages().update.downloading(version, step)
}

export function UpdateProgress({ percent }: { percent: number }) {
  const t = useT()
  return (
    <progress
      aria-label={t.update.progressLabel}
      value={percent}
      max={100}
      className="h-2 w-40 shrink-0 accent-(--accent)"
    />
  )
}
