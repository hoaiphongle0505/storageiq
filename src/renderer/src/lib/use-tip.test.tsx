// @vitest-environment jsdom
import { fireEvent, screen } from '@testing-library/react'
import { describe, expect, it } from 'vitest'
import { DEFAULT_SETTINGS, type AppSettings } from '@shared/app-settings'
import { createFakeApi } from '../test/fake-api'
import { renderWithStores } from '../test/render'
import { useDetailTip, useNameTip, useTip } from './use-tip'

function Probe({ cut }: { cut?: boolean }) {
  const tip = useTip()
  const nameTip = useNameTip()
  const detailTip = useDetailTip()
  return (
    <>
      <button title={tip('Hint')}>Go</button>
      <span data-testid="name" {...nameTip('Full name', cut)}>
        Full…
      </span>
      <span data-testid="detail" title={detailTip('Details')} />
    </>
  )
}

const api = (settings: Partial<AppSettings>) =>
  createFakeApi({
    initialSettings: { settings: { ...DEFAULT_SETTINGS, ...settings }, systemLocale: 'en-US' },
  })

/** jsdom does no layout: say how wide the text is and how much room it has. */
const measure = (element: HTMLElement, scroll: number, client: number) => {
  Object.defineProperty(element, 'scrollWidth', { configurable: true, value: scroll })
  Object.defineProperty(element, 'clientWidth', { configurable: true, value: client })
}

describe('useTip', () => {
  it('keeps the title when tooltips are on', () => {
    renderWithStores(<Probe />, api({ tooltips: true }))
    expect(screen.getByRole('button', { name: 'Go' })).toHaveAttribute('title', 'Hint')
  })
  it('drops the title when they are off, and the name stays', () => {
    renderWithStores(<Probe />, api({ tooltips: false }))
    expect(screen.getByRole('button', { name: 'Go' })).not.toHaveAttribute('title')
  })
})

describe('useNameTip', () => {
  it('shows the full name only while the text is cut off, and removes it on leaving', () => {
    renderWithStores(<Probe />, api({}))
    const name = screen.getByTestId('name')
    measure(name, 80, 80)
    fireEvent.mouseEnter(name)
    expect(name).not.toHaveAttribute('title')
    measure(name, 120, 80)
    fireEvent.mouseEnter(name)
    expect(name).toHaveAttribute('title', 'Full name')
    fireEvent.mouseLeave(name)
    expect(name).not.toHaveAttribute('title')
  })
  it('takes a stated cut as it is, without measuring', () => {
    renderWithStores(<Probe cut />, api({}))
    expect(screen.getByTestId('name')).toHaveAttribute('title', 'Full name')
  })
  it('is silent when switched off', () => {
    renderWithStores(<Probe cut />, api({ tooltipNames: false }))
    const name = screen.getByTestId('name')
    measure(name, 120, 80)
    fireEvent.mouseEnter(name)
    expect(name).not.toHaveAttribute('title')
  })
})

describe('useDetailTip', () => {
  it('follows its own switch, not the button tips', () => {
    renderWithStores(<Probe />, api({ tooltips: false }))
    expect(screen.getByTestId('detail')).toHaveAttribute('title', 'Details')
  })
  it('drops the title when switched off', () => {
    renderWithStores(<Probe />, api({ tooltipDetails: false }))
    expect(screen.getByTestId('detail')).not.toHaveAttribute('title')
  })
})
