// @vitest-environment jsdom
import { screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { describe, expect, it, vi } from 'vitest'
import { DEFAULT_SETTINGS } from '@shared/app-settings'
import { createFakeApi } from '../test/fake-api'
import { renderWithStores } from '../test/render'
import { ViewGroup } from './ViewGroup'

describe('<ViewGroup />', () => {
  it('Tooltips is a menu of three independent switches that each save the opposite value', async () => {
    const api = createFakeApi()
    const user = userEvent.setup()
    renderWithStores(<ViewGroup />, api)
    await user.click(screen.getByRole('button', { name: /^Tooltips/ }))
    const menu = await screen.findByRole('menu', { name: 'Tooltips' })
    const items = within(menu).getAllByRole('menuitemcheckbox')
    expect(items.map((item) => item.getAttribute('aria-checked'))).toEqual(['true', 'true', 'true'])
    await user.click(
      within(menu).getByRole('menuitemcheckbox', { name: 'Full name when it is cut off' }),
    )
    expect(api.setSetting).toHaveBeenCalledWith({ key: 'tooltipNames', value: false })
    await user.click(screen.getByRole('button', { name: /^Tooltips/ }))
    await user.click(
      within(await screen.findByRole('menu', { name: 'Tooltips' })).getByRole('menuitemcheckbox', {
        name: 'Details of a folder, file or block',
      }),
    )
    expect(api.setSetting).toHaveBeenLastCalledWith({ key: 'tooltipDetails', value: false })
  })

  it('User Interface has Theme and Density radio sections, with the current values checked', async () => {
    const api = createFakeApi({
      initialSettings: {
        settings: { ...DEFAULT_SETTINGS, theme: 'dark', density: 'touch' },
        systemLocale: 'en-US',
      },
    })
    const user = userEvent.setup()
    renderWithStores(<ViewGroup />, api)
    await user.click(screen.getByRole('button', { name: /^User Interface/ }))
    const menu = await screen.findByRole('menu', { name: 'User interface' })
    const theme = within(menu).getByRole('group', { name: 'Theme' })
    expect(within(theme).getByRole('menuitemradio', { name: 'Dark' })).toHaveAttribute(
      'aria-checked',
      'true',
    )
    expect(within(theme).getByRole('menuitemradio', { name: 'Light' })).toHaveAttribute(
      'aria-checked',
      'false',
    )
    expect(
      within(theme).getByRole('menuitemradio', { name: 'Use Windows setting' }),
    ).toBeInTheDocument()
    const density = within(menu).getByRole('group', { name: 'Density' })
    expect(within(density).getByRole('menuitemradio', { name: 'Touch' })).toHaveAttribute(
      'aria-checked',
      'true',
    )
    await user.click(within(density).getByRole('menuitemradio', { name: 'Compact' }))
    expect(api.setSetting).toHaveBeenCalledWith({ key: 'density', value: 'compact' })
  })

  it('Language lists every language in its own language and switches without a reload', async () => {
    const api = createFakeApi()
    const user = userEvent.setup()
    const { workspace } = renderWithStores(<ViewGroup />, api)
    await user.click(screen.getByRole('button', { name: /^Language/ }))
    const menu = await screen.findByRole('menu', { name: 'Language' })
    expect(
      within(menu).getByRole('menuitemradio', { name: 'Use Windows language' }),
    ).toHaveAttribute('aria-checked', 'true')
    expect(within(menu).getByRole('menuitemradio', { name: 'English' })).toBeInTheDocument()
    await user.click(within(menu).getByRole('menuitemradio', { name: 'Tiếng Việt' }))
    expect(api.setSetting).toHaveBeenCalledWith({ key: 'language', value: 'vi' })
    await waitFor(() => expect(workspace.getState().language).toBe('vi'))
    expect(screen.getByRole('button', { name: /^Ngôn ngữ/ })).toBeInTheDocument()
  })

  it('a refused save keeps the old value and says so', async () => {
    const api = createFakeApi({ setSetting: vi.fn(async () => DEFAULT_SETTINGS) })
    const user = userEvent.setup()
    renderWithStores(<ViewGroup />, api)
    await user.click(screen.getByRole('button', { name: /^Tooltips/ }))
    await user.click(
      within(await screen.findByRole('menu', { name: 'Tooltips' })).getByRole('menuitemcheckbox', {
        name: 'Hints on buttons and commands',
      }),
    )
    expect(await screen.findByRole('status')).toHaveTextContent(
      'StorageIQ could not save that setting. Your settings are unchanged.',
    )
    await user.click(screen.getByRole('button', { name: /^Tooltips/ }))
    expect(
      within(await screen.findByRole('menu', { name: 'Tooltips' })).getByRole('menuitemcheckbox', {
        name: 'Hints on buttons and commands',
      }),
    ).toHaveAttribute('aria-checked', 'true')
  })
})
