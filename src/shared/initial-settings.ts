import { type AppSettings, DEFAULT_SETTINGS, parseSettings } from './app-settings'

/** What the preload exposes synchronously, so the first paint already has the right language, theme and density. */
export interface InitialSettings {
  settings: AppSettings
  /** The Windows UI language (BCP 47), for `language: 'system'`. */
  systemLocale: string
}

export const INITIAL_SETTINGS_FLAG = '--storageiq-initial='

export function encodeInitialSettings(initial: InitialSettings): string {
  return INITIAL_SETTINGS_FLAG + encodeURIComponent(JSON.stringify(initial))
}

export function decodeInitialSettings(argv: readonly string[]): InitialSettings {
  const fallback: InitialSettings = { settings: DEFAULT_SETTINGS, systemLocale: 'en-US' }
  const arg = argv.find((entry) => entry.startsWith(INITIAL_SETTINGS_FLAG))
  if (arg === undefined) return fallback
  try {
    const parsed = JSON.parse(decodeURIComponent(arg.slice(INITIAL_SETTINGS_FLAG.length))) as {
      settings?: unknown
      systemLocale?: unknown
    }
    return {
      settings: parseSettings(parsed.settings),
      systemLocale: typeof parsed.systemLocale === 'string' ? parsed.systemLocale : 'en-US',
    }
  } catch {
    return fallback
  }
}
