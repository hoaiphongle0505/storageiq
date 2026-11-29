// @vitest-environment jsdom
import { act, fireEvent } from '@testing-library/react'
import { describe, expect, it } from 'vitest'
import { createFakeApi } from '../test/fake-api'
import { renderWithStores } from '../test/render'
import { useSearchShortcut } from './use-search-shortcut'

function Probe() {
  useSearchShortcut()
  return null
}

describe('useSearchShortcut', () => {
  it('Ctrl+F opens the Search tab after a scan', async () => {
    const { workspace } = renderWithStores(<Probe />, createFakeApi())
    await act(() => workspace.getState().startScan('D:\\'))
    const event = new KeyboardEvent('keydown', { key: 'f', ctrlKey: true, cancelable: true })
    act(() => {
      window.dispatchEvent(event)
    })
    expect(event.defaultPrevented).toBe(true)
    expect(workspace.getState().paneTab).toBe('search')
    expect(workspace.getState().searchFocusPending).toBe(true)
  })

  it('does nothing before a scan, with other modifiers, or while a dialog is open', async () => {
    const { workspace } = renderWithStores(<Probe />, createFakeApi())
    fireEvent.keyDown(window, { key: 'f', ctrlKey: true })
    expect(workspace.getState().paneTab).toBe('treemap')
    await act(() => workspace.getState().startScan('D:\\'))
    fireEvent.keyDown(window, { key: 'f', ctrlKey: true, shiftKey: true })
    fireEvent.keyDown(window, { key: 'f', ctrlKey: true, altKey: true })
    fireEvent.keyDown(window, { key: 'f' })
    expect(workspace.getState().paneTab).toBe('treemap')
    const dialog = document.createElement('dialog')
    dialog.setAttribute('open', '')
    document.body.appendChild(dialog)
    fireEvent.keyDown(window, { key: 'f', ctrlKey: true })
    expect(workspace.getState().paneTab).toBe('treemap')
    dialog.remove()
  })
})
