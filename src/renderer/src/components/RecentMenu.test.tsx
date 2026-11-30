// @vitest-environment jsdom
import { screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { describe, expect, it, vi } from 'vitest'
import { createFakeApi, TEST_PLACES } from '../test/fake-api'
import { renderWithStores } from '../test/render'
import { RecentMenu } from './RecentMenu'

const RECENT = ['D:\\Old scan', 'E:\\Photos']

async function openMenu(recent: string[] = RECENT, over = {}) {
  const api = createFakeApi({
    listPlaces: vi.fn(async () => ({ ...TEST_PLACES, recent })),
    ...over,
  })
  const user = userEvent.setup()
  const utils = renderWithStores(<RecentMenu />, api)
  await user.click(screen.getByRole('button', { name: /^Recent scans/ }))
  const menu = await screen.findByRole('menu', { name: 'Recent scans' })
  return { ...utils, api, user, menu }
}

describe('<RecentMenu />', () => {
  it('lists the recent scans and scans the chosen one', async () => {
    const { api, user, menu } = await openMenu()
    expect(await within(menu).findByRole('menuitem', { name: 'D:\\Old scan' })).toBeInTheDocument()
    await user.click(within(menu).getByRole('menuitem', { name: 'E:\\Photos' }))
    expect(api.startScan).toHaveBeenCalledWith('E:\\Photos')
  })

  it('Clear list asks main to clear and the list is empty afterwards', async () => {
    let cleared = false // main persists the clear, so reopening the menu lists nothing
    const clearRecentScans = vi.fn(async () => {
      cleared = true
      return { ...TEST_PLACES, recent: [] }
    })
    const listPlaces = vi.fn(async () => ({ ...TEST_PLACES, recent: cleared ? [] : RECENT }))
    const { workspace, user, menu } = await openMenu(RECENT, { clearRecentScans, listPlaces })
    await within(menu).findByRole('menuitem', { name: 'D:\\Old scan' })
    await user.click(within(menu).getByRole('menuitem', { name: 'Clear list' }))
    expect(clearRecentScans).toHaveBeenCalledTimes(1)
    expect(workspace.getState().places.recent).toEqual([])
    await user.click(screen.getByRole('button', { name: /^Recent scans/ }))
    const reopened = await screen.findByRole('menu', { name: 'Recent scans' })
    expect(within(reopened).getByRole('menuitem', { name: '(none)' })).toHaveAttribute(
      'aria-disabled',
      'true',
    )
    expect(within(reopened).getByRole('menuitem', { name: 'Clear list' })).toHaveAttribute(
      'aria-disabled',
      'true',
    )
  })

  it('Clear list is disabled when there is nothing to clear', async () => {
    const { api, user, menu } = await openMenu([])
    const clear = await within(menu).findByRole('menuitem', { name: 'Clear list' })
    expect(clear).toHaveAttribute('aria-disabled', 'true')
    await user.click(clear)
    expect(api.clearRecentScans).not.toHaveBeenCalled()
  })

  it('a failed clear shows the error banner', async () => {
    const { workspace, user, menu } = await openMenu(RECENT, {
      clearRecentScans: vi.fn(async () => {
        throw new Error('nope')
      }),
    })
    await within(menu).findByRole('menuitem', { name: 'D:\\Old scan' })
    await user.click(within(menu).getByRole('menuitem', { name: 'Clear list' }))
    await vi.waitFor(() => expect(workspace.getState().banner?.tone).toBe('error'))
  })
})
