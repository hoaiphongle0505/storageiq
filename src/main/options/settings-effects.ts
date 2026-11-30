import type { AppSettings, ThemeSetting } from '@shared/app-settings'
import { type Language, resolveLanguage } from '@shared/i18n'

export interface SettingsEffectsDeps {
  /** The Windows UI language, for `language: 'system'`. */
  systemLocale: string
  setLanguage(language: Language): void
  relabelExplorerMenu(): void
  setThemeSource(theme: ThemeSetting): void
}

/** What main does after a saved setting changed. */
export function createSettingsEffects(deps: SettingsEffectsDeps) {
  return (next: AppSettings, previous: AppSettings): void => {
    if (next.language !== previous.language) {
      deps.setLanguage(resolveLanguage(next.language, deps.systemLocale))
      deps.relabelExplorerMenu()
    }
    if (next.theme !== previous.theme) deps.setThemeSource(next.theme)
  }
}
