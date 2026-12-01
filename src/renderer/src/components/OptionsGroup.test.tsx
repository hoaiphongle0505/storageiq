// @vitest-environment jsdom
import { screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { describe, expect, it, vi } from 'vitest'
import type { OptionsChangeResult, OptionsState } from '@shared/ipc-contract'
import { createFakeApi, createVietnameseApi, TEST_APP_INFO } from '../test/fake-api'
import { renderWithStores } from '../test/render'
import { OptionsGroup } from './OptionsGroup'

const OFF: OptionsState = {
  available: true,
  explorerMenu: false,
  runAsAdmin: false,
  runAsAdminLocked: false,
}
const UNAVAILABLE: OptionsState = { ...OFF, available: false }

const MENU = 'Show StorageIQ in Explorer’s context menu'
const ADMIN = 'Always start StorageIQ as administrator'
const CALM = 'Windows did not allow that change. Your settings are unchanged.'

function renderOptions(state: OptionsState = OFF, overrides = {}) {
  const api = createFakeApi({ getOptionsState: vi.fn(async () => state), ...overrides })
  return { ...renderWithStores(<OptionsGroup />, api), api }
}

const menuBox = () => screen.getByRole('checkbox', { name: MENU })
const adminBox = () => screen.getByRole('checkbox', { name: ADMIN })
const columnOf = (box: HTMLElement) => box.closest('label')!.parentElement as HTMLElement

describe('<OptionsGroup />', () => {
  it('shows nothing in the Store build', async () => {
    const { appStore } = renderOptions(OFF, {
      getAppInfo: vi.fn(async () => ({ ...TEST_APP_INFO, store: true })),
    })
    expect(screen.getByRole('group', { name: 'Application' })).toBeInTheDocument()
    await appStore.getState().loadAppInfo()
    await waitFor(() => expect(screen.queryByRole('group')).not.toBeInTheDocument())
  })

  it('renders the Application group with three checkboxes', async () => {
    renderOptions()
    expect(screen.getByRole('group', { name: 'Application' })).toBeInTheDocument()
    await waitFor(() => expect(menuBox()).toBeEnabled())
    expect(screen.getAllByRole('checkbox')).toHaveLength(3)
  })

  it('both are disabled with “Available in the installed app” when unavailable', async () => {
    renderOptions(UNAVAILABLE)
    const captions = await screen.findAllByText('Available in the installed app')
    expect(captions).toHaveLength(2)
    expect(menuBox()).toBeDisabled()
    expect(adminBox()).toBeDisabled()
    expect(menuBox().getAttribute('aria-describedby')).toContain((captions[0] as HTMLElement).id)
    expect(adminBox().getAttribute('aria-describedby')).toContain((captions[1] as HTMLElement).id)
  })

  it('reflects the system state (checked and unchecked)', async () => {
    renderOptions({ ...OFF, explorerMenu: true })
    await waitFor(() => expect(menuBox()).toBeChecked())
    expect(adminBox()).not.toBeChecked()
  })

  it('shows the explanations as visible text that describes each box', async () => {
    renderOptions()
    await waitFor(() => expect(menuBox()).toBeEnabled())
    const menuNote = screen.getByText('Adds “Scan with StorageIQ”')
    const adminNote = screen.getByText('Windows asks at each start')
    expect(adminBox().closest('label')).toHaveAttribute(
      'title',
      expect.stringContaining('Delete asks for no permission'),
    )
    expect(menuBox().getAttribute('aria-describedby')).toContain(menuNote.id)
    expect(adminBox().getAttribute('aria-describedby')).toContain(adminNote.id)
    // The full sentence about Explorer commands is read out too, not only shown as a tip.
    const more = document.getElementById(`${adminNote.id}-more`)
    expect(more).toHaveTextContent('Explorer menu commands run as administrator too')
    expect(adminBox().getAttribute('aria-describedby')).toContain(more!.id)
  })

  it('says Explorer commands as administrator when the box is checked', async () => {
    renderOptions({ ...OFF, runAsAdmin: true })
    expect(await screen.findByText('Explorer commands as admin')).toBeVisible()
  })

  it('shows a visible note and disabled boxes when the registry cannot be read', async () => {
    renderOptions({ ...UNAVAILABLE, readFailed: true })
    const notes = await screen.findAllByText('Could not read this setting')
    expect(notes).toHaveLength(2)
    const note = notes[0] as HTMLElement
    expect(menuBox()).toBeDisabled()
    expect(adminBox()).toBeDisabled()
    expect(menuBox()).not.toBeChecked()
    expect(menuBox().getAttribute('aria-describedby')).toContain(note.id)
    expect(screen.queryByText('Available in the installed app')).toBeNull()
  })

  it('shows the same note when the state call itself rejects', async () => {
    renderOptions(OFF, { getOptionsState: vi.fn().mockRejectedValue(new Error('ipc')) })
    expect((await screen.findAllByText('Could not read this setting'))[0]).toBeVisible()
    expect(menuBox()).toBeDisabled()
  })

  it('toggling calls the setter with a boolean and applies the returned state', async () => {
    const user = userEvent.setup()
    const result: OptionsChangeResult = { state: { ...OFF, explorerMenu: true }, error: null }
    const setExplorerMenu = vi.fn(async () => result)
    renderOptions(OFF, { setExplorerMenu })
    await waitFor(() => expect(menuBox()).toBeEnabled())
    await user.click(menuBox())
    expect(setExplorerMenu).toHaveBeenCalledWith(true)
    await waitFor(() => expect(menuBox()).toBeChecked())
    expect(adminBox()).not.toBeChecked()
  })

  it('shows the Explorer-commands note after changing the administrator option', async () => {
    const user = userEvent.setup()
    const setRunAsAdmin = vi.fn(async () => ({ state: { ...OFF, runAsAdmin: true }, error: null }))
    renderOptions(OFF, { setRunAsAdmin })
    await waitFor(() => expect(adminBox()).toBeEnabled())
    await user.click(adminBox())
    expect(setRunAsAdmin).toHaveBeenCalledWith(true)
    expect(await screen.findByText('Explorer commands as admin')).toBeVisible()
    await waitFor(() => expect(adminBox()).toBeChecked())
  })

  it('does not show the Explorer-commands note before a change', async () => {
    renderOptions()
    await waitFor(() => expect(adminBox()).toBeEnabled())
    expect(screen.queryByText('Explorer commands as admin')).toBeNull()
  })

  it('shows the calm error and keeps the real state when the change fails', async () => {
    const user = userEvent.setup()
    const setExplorerMenu = vi.fn(async () => ({ state: OFF, error: CALM }))
    renderOptions(OFF, { setExplorerMenu })
    await waitFor(() => expect(menuBox()).toBeEnabled())
    await user.click(menuBox())
    expect(await within(columnOf(menuBox())).findByRole('status')).toHaveTextContent(CALM)
    expect(screen.getAllByRole('status')).toHaveLength(1)
    expect(menuBox()).not.toBeChecked()
    expect(screen.queryByText('Explorer commands as admin')).toBeNull()
  })

  it('shows the calm error when the call itself rejects', async () => {
    const user = userEvent.setup()
    renderOptions(OFF, { setRunAsAdmin: vi.fn().mockRejectedValue(new Error('ipc')) })
    await waitFor(() => expect(adminBox()).toBeEnabled())
    await user.click(adminBox())
    expect(await within(columnOf(adminBox())).findByRole('status')).toHaveTextContent(CALM)
    expect(adminBox()).not.toBeChecked()
  })

  it('disables both boxes while a change is in flight', async () => {
    const user = userEvent.setup()
    let finish!: (value: OptionsChangeResult) => void
    const pending = new Promise<OptionsChangeResult>((resolve) => {
      finish = resolve
    })
    renderOptions(OFF, { setExplorerMenu: vi.fn(() => pending) })
    await waitFor(() => expect(menuBox()).toBeEnabled())
    await user.click(menuBox())
    expect(menuBox()).toBeDisabled()
    expect(adminBox()).toBeDisabled()
    finish({ state: { ...OFF, explorerMenu: true }, error: null })
    await waitFor(() => expect(menuBox()).toBeEnabled())
    expect(menuBox()).toBeChecked()
  })

  it('shows the administrator box checked and disabled when locked', async () => {
    renderOptions({ ...OFF, runAsAdmin: true, runAsAdminLocked: true })
    await waitFor(() => expect(adminBox()).toBeChecked())
    expect(adminBox()).toBeDisabled()
    const reason = screen.getByText('Set for all users by your administrator')
    expect(reason).toBeVisible()
    expect(adminBox().getAttribute('aria-describedby')).toContain(reason.id)
    expect(menuBox()).toBeEnabled()
  })

  it('every checkbox has an accessible name', async () => {
    renderOptions()
    await waitFor(() => expect(menuBox()).toBeEnabled())
    for (const box of screen.getAllByRole('checkbox')) {
      expect(box).toHaveAccessibleName(/\S/)
    }
  })
})

describe('<OptionsGroup /> automatic update checks', () => {
  const AUTO = 'Check for updates automatically'
  const CAPTION = 'Off: checks only on request'
  const autoBox = () => screen.getByRole('checkbox', { name: AUTO })

  it('is checked by default, with a visible caption that describes it', async () => {
    renderOptions()
    await waitFor(() => expect(autoBox()).toBeChecked())
    const caption = screen.getByText(CAPTION)
    expect(caption).toBeVisible()
    expect(autoBox().getAttribute('aria-describedby')).toBe(caption.id)
  })

  it('reflects an off setting', async () => {
    renderOptions(OFF, { getAutoUpdate: vi.fn(async () => false) })
    await waitFor(() => expect(autoBox()).not.toBeChecked())
  })

  it('is enabled even when the Windows switches are unavailable (unpackaged)', async () => {
    renderOptions(UNAVAILABLE)
    await screen.findAllByText('Available in the installed app')
    await waitFor(() => expect(autoBox()).toBeEnabled())
    expect(menuBox()).toBeDisabled()
  })

  it('toggling it calls the API with the new value and shows the result', async () => {
    const user = userEvent.setup()
    const { api } = renderOptions(OFF, {
      setAutoUpdate: vi.fn(async (enabled: boolean) => enabled),
    })
    await waitFor(() => expect(autoBox()).toBeEnabled())
    await user.click(autoBox())
    expect(api.setAutoUpdate).toHaveBeenCalledWith(false)
    await waitFor(() => expect(autoBox()).not.toBeChecked())
    await user.click(autoBox())
    expect(api.setAutoUpdate).toHaveBeenLastCalledWith(true)
    await waitFor(() => expect(autoBox()).toBeChecked())
  })

  it('keeps the old value and says so when saving fails', async () => {
    const user = userEvent.setup()
    renderOptions(OFF, { setAutoUpdate: vi.fn().mockRejectedValue(new Error('no')) })
    await waitFor(() => expect(autoBox()).toBeEnabled())
    await user.click(autoBox())
    expect(await within(columnOf(autoBox())).findByRole('status')).toHaveTextContent(
      'StorageIQ could not save that setting. Your settings are unchanged.',
    )
    expect(autoBox()).toBeChecked()
  })

  it('keeps the old value and says so when main returns a different value', async () => {
    const user = userEvent.setup()
    renderOptions(OFF, { setAutoUpdate: vi.fn(async () => true) })
    await waitFor(() => expect(autoBox()).toBeEnabled())
    await user.click(autoBox())
    expect(await within(columnOf(autoBox())).findByRole('status')).toBeInTheDocument()
    expect(autoBox()).toBeChecked()
  })
})

describe('<OptionsGroup /> layout and language', () => {
  it('puts the three checkboxes in three sibling columns of one grid', async () => {
    renderOptions()
    await waitFor(() => expect(menuBox()).toBeEnabled())
    const boxes = screen.getAllByRole('checkbox')
    const columns = boxes.map(columnOf)
    const grid = (columns[0] as HTMLElement).parentElement as HTMLElement
    expect(grid).toHaveClass('grid-cols-3')
    expect(columns.every((column) => column.parentElement === grid)).toBe(true)
    expect(grid.children).toHaveLength(3)
    for (const column of columns) {
      expect(column.querySelectorAll('label')).toHaveLength(1)
      expect(column.querySelectorAll('p')).toHaveLength(1)
    }
  })

  it('is in Vietnamese when the language is Vietnamese', async () => {
    renderWithStores(<OptionsGroup />, createVietnameseApi())
    expect(screen.getAllByRole('checkbox')[0]).toHaveAccessibleName(
      'Hiển thị StorageIQ trong menu chuột phải của Explorer',
    )
  })
})
