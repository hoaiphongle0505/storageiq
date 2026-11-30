import type { AppSettings } from '@shared/app-settings'
import type { Language } from '@shared/i18n'
import { setFormatLanguage } from './format'

/** Puts the settings the CSS and the number formats depend on in effect. Safe without a DOM. */
export function applyDocumentSettings(settings: AppSettings, language: Language): void {
  setFormatLanguage(language)
  if (typeof document === 'undefined') return
  const root = document.documentElement
  root.lang = language
  root.dataset['density'] = settings.density
  if (settings.theme === 'system') delete root.dataset['theme']
  else root.dataset['theme'] = settings.theme
}
