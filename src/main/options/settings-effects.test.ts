import { describe, expect, it, vi } from 'vitest'
import { DEFAULT_SETTINGS } from '@shared/app-settings'
import { createSettingsEffects } from './settings-effects'

function setup(systemLocale = 'en-US') {
  const setLanguage = vi.fn()
  const relabelExplorerMenu = vi.fn()
  const setThemeSource = vi.fn()
  return {
    apply: createSettingsEffects({
      systemLocale,
      setLanguage,
      relabelExplorerMenu,
      setThemeSource,
    }),
    setLanguage,
    relabelExplorerMenu,
    setThemeSource,
  }
}

describe('settings effects', () => {
  it('a language change sets the main language and relabels the Explorer verb', () => {
    const { apply, setLanguage, relabelExplorerMenu } = setup()
    apply({ ...DEFAULT_SETTINGS, language: 'vi' }, DEFAULT_SETTINGS)
    expect(setLanguage).toHaveBeenCalledWith('vi')
    expect(relabelExplorerMenu).toHaveBeenCalledTimes(1)
  })

  it('system follows the Windows language', () => {
    const { apply, setLanguage } = setup('vi-VN')
    apply(DEFAULT_SETTINGS, { ...DEFAULT_SETTINGS, language: 'en' })
    expect(setLanguage).toHaveBeenCalledWith('vi')
  })

  it('other changes do nothing', () => {
    const { apply, setLanguage, relabelExplorerMenu } = setup()
    apply({ ...DEFAULT_SETTINGS, tooltips: false }, DEFAULT_SETTINGS)
    expect(setLanguage).not.toHaveBeenCalled()
    expect(relabelExplorerMenu).not.toHaveBeenCalled()
  })

  it('a theme change sets the native theme source', () => {
    const { apply, setThemeSource } = setup()
    apply({ ...DEFAULT_SETTINGS, theme: 'dark' }, DEFAULT_SETTINGS)
    expect(setThemeSource).toHaveBeenCalledWith('dark')
    apply({ ...DEFAULT_SETTINGS, theme: 'dark' }, { ...DEFAULT_SETTINGS, theme: 'dark' })
    expect(setThemeSource).toHaveBeenCalledTimes(1)
  })
})
