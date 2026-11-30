import { en } from './en'
import type { Messages } from './messages'
import { vi } from './vi'

export type { Messages }

/**
 * Every language the app ships. Adding one is a new catalogue file plus one entry here; the
 * Language menu, the settings validation and the system-language match all read this list.
 * `name` is always shown in the language itself.
 */
export const LANGUAGES = [
  { code: 'en', name: 'English', locale: 'en-US', messages: en },
  { code: 'vi', name: 'Tiếng Việt', locale: 'vi-VN', messages: vi },
] as const

export type Language = (typeof LANGUAGES)[number]['code']
export type LanguageSetting = 'system' | Language
export const LANGUAGE_SETTINGS: readonly LanguageSetting[] = [
  'system',
  ...LANGUAGES.map((language) => language.code),
]

/** `system` follows the Windows UI language: its primary subtag picks the language, else English. */
export function resolveLanguage(setting: LanguageSetting, systemLocale: string): Language {
  if (setting !== 'system') return setting
  const primary = systemLocale.toLowerCase().split(/[-_]/)[0]
  return LANGUAGES.find((language) => language.code === primary)?.code ?? 'en'
}

export function messagesFor(code: Language): Messages {
  return (LANGUAGES.find((language) => language.code === code) ?? LANGUAGES[0]).messages
}

export function localeFor(code: Language): string {
  return (LANGUAGES.find((language) => language.code === code) ?? LANGUAGES[0]).locale
}
