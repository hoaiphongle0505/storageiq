import { LANGUAGE_SETTINGS, type LanguageSetting } from './i18n'

export const THEME_SETTINGS = ['system', 'light', 'dark'] as const
export type ThemeSetting = (typeof THEME_SETTINGS)[number]
export const DENSITY_SETTINGS = ['compact', 'normal', 'touch'] as const
export type DensitySetting = (typeof DENSITY_SETTINGS)[number]

/** StorageIQ's own settings (`userData/settings.json`). */
export interface AppSettings {
  autoUpdate: boolean
  language: LanguageSetting
  theme: ThemeSetting
  density: DensitySetting
  tooltips: boolean
}

export type SettingKey = keyof AppSettings
export type SettingChange = { [K in SettingKey]: { key: K; value: AppSettings[K] } }[SettingKey]

export const DEFAULT_SETTINGS: Readonly<AppSettings> = Object.freeze({
  autoUpdate: true,
  language: 'system',
  theme: 'system',
  density: 'normal',
  tooltips: true,
})

const SETTING_KEYS = Object.keys(DEFAULT_SETTINGS) as SettingKey[]

const isOneOf = (values: readonly unknown[]) => (value: unknown) => values.includes(value)
const IS_VALID: Record<SettingKey, (value: unknown) => boolean> = {
  autoUpdate: (value) => typeof value === 'boolean',
  language: isOneOf(LANGUAGE_SETTINGS),
  theme: isOneOf(THEME_SETTINGS),
  density: isOneOf(DENSITY_SETTINGS),
  tooltips: (value) => typeof value === 'boolean',
}

/** Each key is checked on its own: a bad or missing one takes its default, the rest are kept. */
export function parseSettings(value: unknown): AppSettings {
  const source =
    typeof value === 'object' && value !== null && !Array.isArray(value)
      ? (value as Record<string, unknown>)
      : {}
  const result: Record<string, unknown> = { ...DEFAULT_SETTINGS }
  for (const key of SETTING_KEYS) if (IS_VALID[key](source[key])) result[key] = source[key]
  return result as unknown as AppSettings
}

/** One `{ key, value }` from the renderer: null unless the key is known and the value allowed. */
export function parseSettingChange(value: unknown): SettingChange | null {
  if (typeof value !== 'object' || value === null || Array.isArray(value)) return null
  const { key, value: next } = value as Record<string, unknown>
  if (typeof key !== 'string' || !(SETTING_KEYS as string[]).includes(key)) return null
  return IS_VALID[key as SettingKey](next) ? ({ key, value: next } as SettingChange) : null
}
