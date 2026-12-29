// @vitest-environment jsdom
import { act, screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { describe, expect, it, vi } from 'vitest'
import type { ChangesResult } from '@shared/folder-changes'
import { formatDate, formatSize } from '../lib/format'
import { createFakeApi, createVietnameseApi } from '../test/fake-api'
import { renderWithStores } from '../test/render'
import { LOAD_ERROR_TEXT } from './SideViewParts'
import { ChangesView } from './ChangesView'

const MB = 1_048_576
const GB = 1024 * MB
const AT = Date.UTC(2026, 11, 20, 12)

async function renderView(result: ChangesResult | (() => Promise<ChangesResult>), api = {}) {
  const getChanges = vi.fn(typeof result === 'function' ? result : async () => result)
  const utils = renderWithStores(
    <ChangesView height={260} />,
    createFakeApi({ getChanges, ...api }),
  )
  await act(() => utils.workspace.getState().startScan('D:\\'))
  return { ...utils, getChanges }
}

describe('<ChangesView />', () => {
  it('lists the folders that changed, with before, now and the signed change', async () => {
    await renderView({
      kind: 'compared',
      previousAt: AT,
      rows: [
        { path: 'D:\\Videos', before: GB, now: 3 * GB, change: 2 * GB },
        { path: 'D:\\Temp', before: 500 * MB, now: 100 * MB, change: -400 * MB },
      ],
    })
    expect(
      await screen.findByText(new RegExp(`Compared with the scan of ${formatDate(AT)}`)),
    ).toBeInTheDocument()
    expect(screen.getAllByRole('columnheader').map((header) => header.textContent)).toEqual([
      'Folder',
      'Before',
      'Now',
      'Change',
    ])
    const [videos, temp] = screen.getAllByRole('row').slice(1)
    expect(
      [within(videos!).getByRole('rowheader'), ...within(videos!).getAllByRole('cell')].map(
        (cell) => cell.textContent,
      ),
    ).toEqual([
      'D:\\Videos',
      formatSize(GB, 'auto'),
      formatSize(3 * GB, 'auto'),
      `+${formatSize(2 * GB, 'auto')}`,
    ])
    expect(within(temp!).getAllByRole('cell')[2]).toHaveTextContent(
      `−${formatSize(400 * MB, 'auto')}`,
    )
  })

  it('says so when nothing changed enough', async () => {
    await renderView({ kind: 'compared', previousAt: AT, rows: [] })
    expect(
      await screen.findByText('No folder changed by 1 MB or more since then.'),
    ).toBeInTheDocument()
    expect(screen.queryByRole('table')).toBeNull()
  })

  it('explains the first scan of a place, and a scan that has not finished', async () => {
    const first = await renderView({ kind: 'first' })
    expect(await screen.findByText(/first scan of this place/)).toBeInTheDocument()
    first.unmount()
    await renderView({ kind: 'unavailable' })
    expect(
      await screen.findByText('The changes show when a scan has finished.'),
    ).toBeInTheDocument()
  })

  it('asks for the current scan, and says the view could not load when the call fails', async () => {
    const user = userEvent.setup()
    let fail = true
    const { getChanges } = await renderView(async () => {
      if (fail) throw new Error('scanner busy')
      return { kind: 'first' }
    })
    expect(getChanges).toHaveBeenCalledWith('scan-1')
    expect(await screen.findByText(LOAD_ERROR_TEXT)).toBeInTheDocument()
    fail = false
    await user.click(screen.getByRole('button', { name: 'Try again' }))
    expect(await screen.findByText(/first scan of this place/)).toBeInTheDocument()
  })
})

it('shows the tab name and the table in Vietnamese', async () => {
  const utils = renderWithStores(
    <ChangesView height={260} />,
    createVietnameseApi({
      getChanges: vi.fn(async (): Promise<ChangesResult> => ({
        kind: 'compared',
        previousAt: AT,
        rows: [{ path: 'D:\\A', before: MB, now: 5 * MB, change: 4 * MB }],
      })),
    }),
  )
  await act(() => utils.workspace.getState().startScan('D:\\'))
  expect(await screen.findByRole('region', { name: 'Thay đổi' })).toBeInTheDocument()
  expect(screen.getAllByRole('columnheader').map((header) => header.textContent)).toEqual([
    'Thư mục',
    'Trước',
    'Bây giờ',
    'Thay đổi',
  ])
})
