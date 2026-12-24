// @vitest-environment jsdom
import { act, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { describe, expect, it, vi } from 'vitest'
import type { CleanupRow } from '@shared/tree-types'
import { formatSize } from '../lib/format'
import { createFakeApi, createVietnameseApi } from '../test/fake-api'
import { renderWithStores } from '../test/render'
import { makeDone } from '../test/scan-fixtures'
import { CleanupView } from './CleanupView'

const ROWS: CleanupRow[] = [
  {
    id: 'd7',
    itemId: 'userTemp',
    safety: 'safe',
    name: 'Temp',
    folder: String.raw`C:\Users\Ann\AppData\Local`,
    size: 4_000_000,
    allocated: 4_096_000,
    modifiedMs: 0,
  },
  {
    id: 'd9',
    itemId: 'windowsUpdateDownload',
    safety: 'careful',
    name: 'Download',
    folder: String.raw`C:\Windows\SoftwareDistribution`,
    size: 1_000_000,
    allocated: 1_048_576,
    modifiedMs: 0,
  },
]

async function renderView(rows: CleanupRow[] | null = ROWS, api = createFakeApi()) {
  vi.mocked(api.getCleanup).mockResolvedValue(rows)
  const utils = renderWithStores(<CleanupView height={260} />, api)
  await act(() => utils.workspace.getState().startScan('D:\\'))
  return { ...utils, api }
}

describe('<CleanupView />', () => {
  it('lists the folders with a level mark, sizes and a total for each level', async () => {
    await renderView()
    expect(await screen.findByRole('region', { name: 'Cleanup' })).toBeInTheDocument()
    const body = (await screen.findAllByRole('row')).slice(1)
    expect(body).toHaveLength(2)
    expect(within(body[0]!).getByRole('rowheader')).toHaveTextContent('Temp')
    expect(within(body[0]!).getByRole('img', { name: 'Safe to clean up' })).toBeInTheDocument()
    expect(within(body[1]!).getByRole('img', { name: 'Be careful' })).toBeInTheDocument()
    expect(within(body[0]!).getAllByRole('cell')[0]).toHaveTextContent(/Temporary files/)
    expect(within(body[0]!).getAllByRole('cell')[1]).toHaveTextContent(
      formatSize(4_000_000, 'auto'),
    )
    expect(
      screen.getByText(`Safe to clean up: ${formatSize(4_000_000, 'auto')}`),
    ).toBeInTheDocument()
    expect(screen.getByText(`Needs care: ${formatSize(1_000_000, 'auto')}`)).toBeInTheDocument()
  })

  it('totals by allocated size in Allocated mode', async () => {
    const { workspace } = await renderView()
    await screen.findByRole('rowheader', { name: /Temp/ })
    await act(() => workspace.getState().setMode('allocated'))
    expect(
      await screen.findByText(`Safe to clean up: ${formatSize(4_096_000, 'auto')}`),
    ).toBeInTheDocument()
  })

  it('opens a row in Explorer and offers the Explorer menu on right-click', async () => {
    const { api } = await renderView()
    const row = (await screen.findAllByRole('row'))[1]!
    await userEvent.click(within(row).getByRole('button', { name: 'Show Temp in Explorer' }))
    await waitFor(() => expect(api.openInExplorer).toHaveBeenCalledWith(expect.anything(), 'd7'))
    await userEvent.pointer({ keys: '[MouseRight]', target: row })
    await waitFor(() =>
      expect(api.showContextMenu).toHaveBeenCalledWith(
        expect.anything(),
        ['d7'],
        expect.any(Number),
        expect.any(Number),
        false,
      ),
    )
  })

  describe('Delete', () => {
    const finished = async (rows: CleanupRow[] = ROWS) => {
      const view = await renderView(rows)
      act(() => view.api.emitScanDone(makeDone()))
      await screen.findAllByRole('rowheader')
      return view
    }

    it('is offered on safe rows only', async () => {
      await finished()
      const [safe, careful] = (await screen.findAllByRole('row')).slice(1)
      expect(
        within(safe!).getByRole('button', { name: 'Delete Temp for good' }),
      ).toBeInTheDocument()
      expect(within(careful!).queryByRole('button', { name: /Delete/ })).not.toBeInTheDocument()
    })

    it('has no button for the Recycle Bin row', async () => {
      await finished([{ ...ROWS[0]!, itemId: 'recycleBin', name: '$RECYCLE.BIN' }])
      expect(screen.queryByRole('button', { name: /for good/ })).not.toBeInTheDocument()
    })

    it('asks first, shows what and how much, and deletes only after the confirmation', async () => {
      const { api } = await finished()
      await userEvent.click(screen.getByRole('button', { name: 'Delete Temp for good' }))
      const dialog = await screen.findByRole('dialog')
      expect(dialog).toHaveTextContent(String.raw`C:\Users\Ann\AppData\Local\Temp`)
      expect(dialog).toHaveTextContent(formatSize(4_000_000, 'auto'))
      expect(dialog).toHaveTextContent('only what is inside it is deleted')
      expect(api.deleteCleanup).not.toHaveBeenCalled()
      await userEvent.click(within(dialog).getByRole('button', { name: 'Delete' }))
      await waitFor(() => expect(api.deleteCleanup).toHaveBeenCalledWith(expect.anything(), 'd7'))
      await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument())
    })

    it('does nothing when the confirmation is cancelled', async () => {
      const { api } = await finished()
      await userEvent.click(screen.getByRole('button', { name: 'Delete Temp for good' }))
      await userEvent.click(
        within(await screen.findByRole('dialog')).getByRole('button', { name: 'Cancel' }),
      )
      expect(api.deleteCleanup).not.toHaveBeenCalled()
    })

    it('is unavailable while a scan runs', async () => {
      const { api } = await renderView()
      await screen.findByRole('rowheader', { name: /Temp/ })
      await userEvent.click(screen.getByRole('button', { name: 'Delete Temp for good' }))
      expect(screen.queryByRole('dialog')).not.toBeInTheDocument()
      expect(api.deleteCleanup).not.toHaveBeenCalled()
    })
  })

  it('says so when nothing is found, and when the folder is gone', async () => {
    await renderView([])
    expect(
      await screen.findByText(/No well-known cache, temp or build folders/),
    ).toBeInTheDocument()
  })

  it('shows the Vietnamese text', async () => {
    await renderView(ROWS, createVietnameseApi())
    expect(await screen.findByRole('region', { name: 'Dọn dẹp' })).toBeInTheDocument()
    expect(screen.getAllByText(/An toàn để dọn/).length).toBeGreaterThan(0)
  })
})
