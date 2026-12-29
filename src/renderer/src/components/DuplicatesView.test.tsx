// @vitest-environment jsdom
import { act, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { describe, expect, it, vi } from 'vitest'
import type { DuplicatesResult } from '@shared/duplicates'
import { formatSize } from '../lib/format'
import { createFakeApi, createVietnameseApi } from '../test/fake-api'
import { renderWithStores } from '../test/render'
import { makeDone } from '../test/scan-fixtures'
import { DuplicatesView } from './DuplicatesView'

const MB = 1_048_576
const RESULT: DuplicatesResult = {
  groupCount: 2,
  wastedBytes: 30 * MB,
  groups: [
    {
      size: 10 * MB,
      count: 3,
      files: [
        { id: 'f1', name: 'movie.mp4', folder: 'D:\\Videos', modifiedMs: Date.UTC(2025, 0, 5) },
        {
          id: 'f2',
          name: 'movie copy.mp4',
          folder: 'D:\\Backup',
          modifiedMs: Date.UTC(2025, 5, 1),
        },
        { id: 'f3', name: 'movie (2).mp4', folder: 'D:\\Backup', modifiedMs: Date.UTC(2026, 0, 1) },
      ],
    },
    {
      size: 10 * MB,
      count: 2,
      files: [
        { id: 'f4', name: 'a.iso', folder: 'D:\\ISO', modifiedMs: 0 },
        { id: 'f5', name: 'b.iso', folder: 'D:\\ISO', modifiedMs: 0 },
      ],
    },
  ],
}

/** A finished scan, so the search is allowed. */
async function renderView(answer: DuplicatesResult | null | (() => Promise<unknown>) = RESULT) {
  const api = createFakeApi({
    findDuplicates: vi.fn(typeof answer === 'function' ? (answer as never) : async () => answer),
  })
  const utils = renderWithStores(<DuplicatesView height={300} />, api)
  await act(() => utils.workspace.getState().startScan('D:\\'))
  act(() => api.emitScanDone(makeDone()))
  return { ...utils, api }
}

const findButton = () => screen.getByRole('button', { name: 'Find duplicates' })

describe('<DuplicatesView />', () => {
  it('reads nothing until the button is pressed, and says what it will do', async () => {
    const { api } = await renderView()
    expect(screen.getByText(/exactly the same content/)).toBeInTheDocument()
    expect(screen.getByText(/skips files that are only in the cloud/)).toBeInTheDocument()
    expect(api.findDuplicates).not.toHaveBeenCalled()
  })

  it('lists each group with its copies, oldest first, and the space the extra copies take', async () => {
    const user = userEvent.setup()
    const { api } = await renderView()
    await user.click(findButton())
    expect(api.findDuplicates).toHaveBeenCalledWith('scan-1', 'd0')
    expect(
      await screen.findByText(
        `2 groups of identical files. The extra copies take ${formatSize(30 * MB, 'auto')}.`,
      ),
    ).toBeInTheDocument()
    expect(screen.getByRole('columnheader', { name: 'Name' }).parentElement?.textContent).toContain(
      'Folder',
    )
    expect(
      screen.getByText(
        `3 copies of ${formatSize(10 * MB, 'auto')} · ${formatSize(20 * MB, 'auto')} wasted`,
      ),
    ).toBeInTheDocument()
    const names = screen.getAllByRole('rowheader').map((cell) => cell.textContent)
    expect(names).toEqual(['movie.mp4', 'movie copy.mp4', 'movie (2).mp4', 'a.iso', 'b.iso'])
    const row = screen.getByRole('row', { name: /movie copy\.mp4/ })
    expect(within(row).getByText('D:\\Backup')).toBeInTheDocument()
    await user.click(within(row).getByRole('button', { name: 'Show movie copy.mp4 in Explorer' }))
    expect(api.openInExplorer).toHaveBeenCalledWith('scan-1', 'f2')
  })

  it('uses the singular for one group and for one copy that is not listed', async () => {
    const user = userEvent.setup()
    await renderView({
      groupCount: 1,
      wastedBytes: 10 * MB,
      groups: [
        {
          size: 10 * MB,
          count: 3,
          files: [
            { id: 'f1', name: 'a.mp4', folder: 'D:\\A', modifiedMs: 0 },
            { id: 'f2', name: 'b.mp4', folder: 'D:\\B', modifiedMs: 0 },
          ],
        },
      ],
    })
    await user.click(findButton())
    expect(await screen.findByText(/^1 group of identical files\./)).toBeInTheDocument()
    expect(screen.getByText(/1 more copy is not listed\./)).toBeInTheDocument()
  })

  it('lets a finished search run again, because the files may have changed since', async () => {
    const user = userEvent.setup()
    const { api } = await renderView()
    await user.click(findButton())
    await screen.findByText(/2 groups of identical files/)
    await user.click(screen.getByRole('button', { name: 'Search again' }))
    await waitFor(() => expect(api.findDuplicates).toHaveBeenCalledTimes(2))
    expect(await screen.findByText(/2 groups of identical files/)).toBeInTheDocument()
  })

  it('says so when no duplicates were found, and lets the search run again', async () => {
    const user = userEvent.setup()
    await renderView({ groups: [], groupCount: 0, wastedBytes: 0 })
    await user.click(findButton())
    expect(await screen.findByText(/No identical files of 1 MB or more/)).toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Search again' })).toBeInTheDocument()
  })

  it('shows it is searching with a Stop button; Stop tells the scanner and ignores a late answer', async () => {
    const user = userEvent.setup()
    let answer: (result: DuplicatesResult) => void = () => undefined
    const { api } = await renderView(
      () =>
        new Promise<DuplicatesResult>((resolve) => {
          answer = resolve
        }),
    )
    await user.click(findButton())
    expect(await screen.findByRole('status')).toHaveTextContent('Looking for duplicates')
    await user.click(screen.getByRole('button', { name: 'Stop' }))
    expect(api.cancelDuplicates).toHaveBeenCalledWith('scan-1')
    expect(screen.getByText('The search was stopped.')).toBeInTheDocument()
    await act(async () => answer(RESULT))
    expect(screen.getByText('The search was stopped.')).toBeInTheDocument()
    expect(screen.queryByText(/groups of identical files/)).toBeNull()
  })

  it('does not start during a scan, and says why', async () => {
    const user = userEvent.setup()
    const api = createFakeApi()
    const utils = renderWithStores(<DuplicatesView height={300} />, api)
    await act(() => utils.workspace.getState().startScan('D:\\'))
    expect(findButton()).toHaveAttribute('aria-disabled', 'true')
    expect(screen.getByText('Wait for the scan to finish first.')).toBeInTheDocument()
    await user.click(findButton())
    expect(api.findDuplicates).not.toHaveBeenCalled()
    act(() => api.emitScanDone(makeDone()))
    expect(findButton()).not.toHaveAttribute('aria-disabled')
  })

  it('says the folder is gone when the scanner has no answer, and that it failed when the call fails', async () => {
    const user = userEvent.setup()
    const gone = await renderView(null)
    await user.click(findButton())
    expect(
      await screen.findByText('That item no longer exists. The list was refreshed.'),
    ).toBeInTheDocument()
    gone.unmount()

    await renderView(async () => {
      throw new Error('scanner busy')
    })
    await user.click(findButton())
    expect(await screen.findByText('Couldn’t load this view.')).toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Try again' })).toBeInTheDocument()
  })

  it('shows a result only for the folder it was run for', async () => {
    const user = userEvent.setup()
    const { workspace } = await renderView()
    await user.click(findButton())
    await screen.findByText(/groups of identical files/)
    act(() => workspace.getState().select('d1'))
    await waitFor(() => expect(screen.queryByText(/groups of identical files/)).toBeNull())
    expect(findButton()).toBeInTheDocument()
  })
})

it('speaks Vietnamese', async () => {
  const api = createVietnameseApi()
  const utils = renderWithStores(<DuplicatesView height={300} />, api)
  await act(() => utils.workspace.getState().startScan('D:\\'))
  expect(await screen.findByRole('region', { name: 'Tệp trùng' })).toBeInTheDocument()
  expect(screen.getByRole('button', { name: 'Tìm tệp trùng' })).toBeInTheDocument()
})
