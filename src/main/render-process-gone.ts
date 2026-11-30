import type { RenderProcessGoneDetails } from 'electron'

export type RenderProcessGoneAction = 'ignore' | 'fail-startup' | 'reload' | 'quit'

export interface RenderProcessGoneInput {
  reason: RenderProcessGoneDetails['reason']
  /** The app has started quitting. */
  quitting: boolean
  /** The window finished its first successful load. */
  loaded: boolean
  /** The window was already reloaded once after a renderer crash. */
  reloadedAfterCrash: boolean
}

/** Spec §4 / roadmap carry-over 5. */
export function decideRenderProcessGone(input: RenderProcessGoneInput): RenderProcessGoneAction {
  if (input.reason === 'clean-exit' || input.quitting) return 'ignore'
  if (!input.loaded) return 'fail-startup'
  return input.reloadedAfterCrash ? 'quit' : 'reload'
}

/**
 * The reload path after a renderer crash. The scan is stopped first: the dialog is synchronous
 * and modal, and its text says the scan was stopped.
 */
export function reloadAfterRendererCrash(steps: {
  stopScan?: () => void
  showDialog: () => void
  reload: () => void
}): void {
  steps.stopScan?.()
  steps.showDialog()
  steps.reload()
}
