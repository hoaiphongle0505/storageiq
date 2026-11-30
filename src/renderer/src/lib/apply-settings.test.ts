// @vitest-environment jsdom
import { afterEach, describe, expect, it } from 'vitest'
import { DEFAULT_SETTINGS } from '@shared/app-settings'
import { applyDocumentSettings } from './apply-settings'

afterEach(() => {
  document.documentElement.removeAttribute('data-theme')
  document.documentElement.removeAttribute('data-density')
})

describe('applyDocumentSettings', () => {
  it('sets language, density and an explicit theme', () => {
    applyDocumentSettings({ ...DEFAULT_SETTINGS, theme: 'dark', density: 'touch' }, 'vi')
    const root = document.documentElement
    expect(root.lang).toBe('vi')
    expect(root.dataset['density']).toBe('touch')
    expect(root.dataset['theme']).toBe('dark')
  })

  it('removes data-theme for the Windows setting so the media query decides', () => {
    applyDocumentSettings({ ...DEFAULT_SETTINGS, theme: 'light' }, 'en')
    applyDocumentSettings(DEFAULT_SETTINGS, 'en')
    expect(document.documentElement.hasAttribute('data-theme')).toBe(false)
  })
})
