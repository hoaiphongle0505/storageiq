import { type Messages, messagesFor } from '@shared/i18n'
import { useWorkspace } from '../stores/workspace-store-context'

/** The active language's text; the component re-renders when the language changes. */
export function useT(): Messages {
  return messagesFor(useWorkspace((s) => s.language))
}
