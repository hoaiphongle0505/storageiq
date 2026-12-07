// @vitest-environment jsdom
import { screen } from '@testing-library/react'
import { describe, expect, it } from 'vitest'
import { DEFAULT_SETTINGS, type AppSettings } from '@shared/app-settings'
import { createFakeApi } from '../test/fake-api'
import { renderWithStores } from '../test/render'
import { KnownBadge } from './KnownBadge'

const api = (settings: Partial<AppSettings> = {}) =>
  createFakeApi({
    initialSettings: { settings: { ...DEFAULT_SETTINGS, ...settings }, systemLocale: 'en-US' },
  })

describe('<KnownBadge />', () => {
  it('names the level and explains the item in its tip', () => {
    renderWithStores(<KnownBadge name="WinSxS" kind="folder" />, api())
    const badge = screen.getByRole('img', { name: 'Be careful' })
    expect(badge).toHaveTextContent('!')
    expect(badge.title).toContain('component store')
    expect(badge.title).toContain('Do not delete it by hand')
  })
  it('keeps the mark but drops the tip when the details tips are off', () => {
    renderWithStores(<KnownBadge name="pagefile.sys" kind="file" />, api({ tooltipDetails: false }))
    const badge = screen.getByRole('img', { name: 'Do not delete by hand' })
    expect(badge).not.toHaveAttribute('title')
  })
  it('shows nothing for an unknown name', () => {
    renderWithStores(<KnownBadge name="Photos" kind="folder" />, api())
    expect(screen.queryByRole('img')).not.toBeInTheDocument()
  })
})
