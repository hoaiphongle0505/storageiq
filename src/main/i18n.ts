import { type Language, type Messages, messagesFor } from '@shared/i18n'

let current: Language = 'en'

/** The language main uses for dialogs, errors, the Explorer verb and exports. */
export function setMainLanguage(language: Language): void {
  current = language
}
export const mainLanguage = (): Language => current
export const mainMessages = (): Messages => messagesFor(current)
