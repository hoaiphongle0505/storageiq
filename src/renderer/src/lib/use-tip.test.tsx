// @vitest-environment jsdom
import { screen } from '@testing-library/react'
import { describe, expect, it } from 'vitest'
import { DEFAULT_SETTINGS } from '@shared/app-settings'
import { createFakeApi } from '../test/fake-api'
import { renderWithStores } from '../test/render'
import { useTip } from './use-tip'

function Probe() {
  const tip = useTip()
  return <button title={tip('Hint')}>Go</button>
}

const api = (tooltips: boolean) =>
  createFakeApi({
    initialSettings: { settings: { ...DEFAULT_SETTINGS, tooltips }, systemLocale: 'en-US' },
  })

describe('useTip', () => {
  it('keeps the title when tooltips are on', () => {
    renderWithStores(<Probe />, api(true))
    expect(screen.getByRole('button', { name: 'Go' })).toHaveAttribute('title', 'Hint')
  })
  it('drops the title when they are off, and the name stays', () => {
    renderWithStores(<Probe />, api(false))
    expect(screen.getByRole('button', { name: 'Go' })).not.toHaveAttribute('title')
  })
})
