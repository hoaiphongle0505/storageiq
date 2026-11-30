import { describe, expect, it } from 'vitest'
import { DEFAULT_SETTINGS, parseSettingChange, parseSettings } from './app-settings'

describe('parseSettings', () => {
  it('gives the defaults for anything that is not an object', () => {
    for (const value of [undefined, null, 5, 'x', [], true]) {
      expect(parseSettings(value)).toEqual(DEFAULT_SETTINGS)
    }
  })

  it('keeps each valid key and falls back per key, without discarding the others', () => {
    expect(
      parseSettings({
        autoUpdate: false,
        language: 'fr',
        theme: 'dark',
        density: 'huge',
        tooltips: 'yes',
        extra: 1,
      }),
    ).toEqual({ ...DEFAULT_SETTINGS, autoUpdate: false, theme: 'dark' })
  })

  it('accepts every documented value', () => {
    expect(
      parseSettings({
        autoUpdate: true,
        language: 'vi',
        theme: 'light',
        density: 'touch',
        tooltips: false,
        tooltipNames: false,
        tooltipDetails: false,
        ribbonCollapsed: true,
      }),
    ).toEqual({
      autoUpdate: true,
      language: 'vi',
      theme: 'light',
      density: 'touch',
      tooltips: false,
      tooltipNames: false,
      tooltipDetails: false,
      ribbonCollapsed: true,
    })
  })
})

describe('parseSettingChange', () => {
  it('accepts one valid change', () => {
    expect(parseSettingChange({ key: 'theme', value: 'dark' })).toEqual({
      key: 'theme',
      value: 'dark',
    })
    expect(parseSettingChange({ key: 'tooltips', value: false })).toEqual({
      key: 'tooltips',
      value: false,
    })
  })

  it.each([
    null,
    'theme',
    [],
    {},
    { key: 'theme' },
    { key: 'theme', value: 'purple' },
    { key: 'theme', value: 1 },
    { key: 'tooltips', value: 'false' },
    { key: 'ribbonCollapsed', value: 1 },
    { key: 'autoUpdate', value: 0 },
    { key: 'language', value: 'de' },
    { key: 'density', value: 'Compact' },
    { key: '__proto__', value: true },
    { key: 'unknown', value: true },
  ])('rejects %j', (value) => {
    expect(parseSettingChange(value)).toBeNull()
  })
})
