import { useWorkspace } from '../stores/workspace-store-context'

/** `title={tip(text)}`: the hover tip, or nothing when Tooltips are off. */
export function useTip(): (text?: string) => string | undefined {
  const on = useWorkspace((s) => s.settings.tooltips)
  return (text) => (on ? text : undefined)
}
