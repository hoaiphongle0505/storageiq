// @vitest-environment jsdom
import { screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { describe, expect, it, vi } from 'vitest'
import { renderWithStores } from '../test/render'
import { MenuButton } from './MenuButton'

describe('<MenuButton /> radio entries', () => {
  it('renders menuitemradio items and focuses the first one on keyboard open', async () => {
    const user = userEvent.setup()
    const onSelect = vi.fn()
    renderWithStores(
      <MenuButton
        menuLabel="Pick"
        sections={[
          {
            id: 's',
            entries: [
              { id: 'a', label: 'A', checked: true, onSelect },
              { id: 'b', label: 'B', checked: false, onSelect },
            ],
          },
        ]}
      >
        Open
      </MenuButton>,
    )
    screen.getByRole('button', { name: 'Open' }).focus()
    await user.keyboard('{ArrowDown}')
    const a = await screen.findByRole('menuitemradio', { name: 'A' })
    expect(a).toHaveAttribute('aria-checked', 'true')
    expect(screen.getByRole('menuitemradio', { name: 'B' })).toHaveAttribute(
      'aria-checked',
      'false',
    )
    expect(a).toHaveFocus()
  })
})
