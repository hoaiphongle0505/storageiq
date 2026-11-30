import { describe, expect, it } from 'vitest'
import { DEFAULT_SETTINGS } from './app-settings'
import {
  decodeInitialSettings,
  encodeInitialSettings,
  INITIAL_SETTINGS_FLAG,
} from './initial-settings'

describe('initial settings hand-off', () => {
  it('round-trips through one command-line argument', () => {
    const initial = {
      settings: { ...DEFAULT_SETTINGS, language: 'vi' as const, theme: 'dark' as const },
      systemLocale: 'vi-VN',
    }
    const arg = encodeInitialSettings(initial)
    expect(arg.startsWith(INITIAL_SETTINGS_FLAG)).toBe(true)
    expect(decodeInitialSettings(['electron', '.', arg, '--other'])).toEqual(initial)
  })

  it('falls back to defaults when the argument is missing or damaged', () => {
    const fallback = { settings: DEFAULT_SETTINGS, systemLocale: 'en-US' }
    expect(decodeInitialSettings([])).toEqual(fallback)
    expect(decodeInitialSettings([`${INITIAL_SETTINGS_FLAG}%7Bnope`])).toEqual(fallback)
    expect(
      decodeInitialSettings([
        `${INITIAL_SETTINGS_FLAG}${encodeURIComponent('{"settings":{"theme":"zzz"}}')}`,
      ]),
    ).toEqual(fallback)
  })
})
