// @vitest-environment jsdom
import { act, fireEvent, screen, waitFor } from '@testing-library/react'
import { describe, expect, it, vi } from 'vitest'
import { EMPTY_SEARCH } from '@shared/search-criteria'
import type { SearchResult } from '@shared/tree-types'
import { GONE_MESSAGE } from '../stores/workspace-store'
import { createFakeApi, createVietnameseApi, TEST_SEARCH_ROWS } from '../test/fake-api'
import { renderWithStores } from '../test/render'
import { makeDone } from '../test/scan-fixtures'
import { LOAD_ERROR_TEXT } from './SideViewParts'
import {
  NO_CRITERIA_TEXT,
  NO_MATCHES_TEXT,
  SEARCH_DEBOUNCE_MS,
  SearchView,
  searchStatusText,
} from './SearchView'

async function renderView(api = createFakeApi()) {
  const utils = renderWithStores(<SearchView height={260} />, api)
  await act(() => utils.workspace.getState().startScan('D:\\'))
  return { ...utils, api }
}

const box = () => screen.getByRole('textbox', { name: 'Search by name' })
const type = (text: string) => fireEvent.change(box(), { target: { value: text } })
const result = (names: string[], total = names.length): SearchResult => ({
  rows: names.map((name, i) => ({
    ...TEST_SEARCH_ROWS[1]!,
    id: `f${i + 10}`,
    name,
  })),
  total,
})

describe('searchStatusText', () => {
  it('reads like the spec', () => {
    expect(searchStatusText(1234, 1234)).toBe('1,234 matches')
    expect(searchStatusText(1, 1)).toBe('1 match')
    expect(searchStatusText(12345, 1000)).toBe('Showing 1,000 of 12,345 matches')
  })
})

describe('<SearchView />', () => {
  it('shows a hint and runs nothing while no text and no filter is set', async () => {
    const { api } = await renderView()
    expect(screen.getByRole('region', { name: 'Search' })).toBeInTheDocument()
    expect(screen.getByText(NO_CRITERIA_TEXT)).toBeInTheDocument()
    await new Promise((r) => setTimeout(r, SEARCH_DEBOUNCE_MS + 50))
    expect(api.searchNodes).not.toHaveBeenCalled()
  })

  it('searches once after 300 ms of quiet, with the latest text, and lists the rows', async () => {
    const { api, workspace } = await renderView()
    type('m')
    type('mo')
    type('mov')
    expect(api.searchNodes).not.toHaveBeenCalled()
    await screen.findByRole('row', { name: /movie\.mp4/ })
    expect(api.searchNodes).toHaveBeenCalledTimes(1)
    expect(api.searchNodes).toHaveBeenCalledWith(expect.any(String), expect.any(String), 'size', {
      ...EMPTY_SEARCH,
      text: 'mov',
    })
    expect(workspace.getState().search.text).toBe('mov')
    expect(screen.getByRole('row', { name: /^Videos/ })).toBeInTheDocument()
    expect(screen.getByRole('status')).toHaveTextContent('2 matches')
  })

  it('sizes result rows from the density token, which compact and touch override', async () => {
    await renderView()
    type('mov')
    expect(await screen.findByRole('row', { name: /movie\.mp4/ })).toHaveClass(
      'h-(--size-tree-row)',
    )
  })

  it('a filter alone starts a search', async () => {
    const { api } = await renderView()
    fireEvent.change(screen.getByRole('combobox', { name: 'Min size' }), {
      target: { value: '10485760' },
    })
    await waitFor(() => expect(api.searchNodes).toHaveBeenCalledTimes(1))
    expect(api.searchNodes).toHaveBeenCalledWith(expect.any(String), expect.any(String), 'size', {
      ...EMPTY_SEARCH,
      minBytes: 10485760,
    })
    for (const [name, value] of [
      ['Type', 'image'],
      ['Age', '365'],
      ['Show', 'folders'],
    ] as const) {
      fireEvent.change(screen.getByRole('combobox', { name }), { target: { value } })
    }
    await waitFor(() => expect(api.searchNodes).toHaveBeenCalledTimes(2))
    expect(api.searchNodes).toHaveBeenLastCalledWith(
      expect.any(String),
      expect.any(String),
      'size',
      { text: '', minBytes: 10485760, category: 'image', olderThanDays: 365, show: 'folders' },
    )
  })

  it('says "Showing 1,000 of 12,345 matches" when the answer is capped', async () => {
    const api = createFakeApi()
    vi.mocked(api.searchNodes).mockResolvedValue(result(['a.bin'], 12345))
    await renderView(api)
    type('a')
    await screen.findByRole('row', { name: /a\.bin/ })
    expect(screen.getByRole('status')).toHaveTextContent('Showing 1 of 12,345 matches')
  })

  it('says so when nothing matches', async () => {
    const api = createFakeApi()
    vi.mocked(api.searchNodes).mockResolvedValue({ rows: [], total: 0 })
    await renderView(api)
    type('zzz')
    expect(await screen.findByText(NO_MATCHES_TEXT)).toBeInTheDocument()
  })

  it('drops an answer that arrives after newer criteria', async () => {
    const api = createFakeApi()
    const resolvers: Array<(value: SearchResult) => void> = []
    vi.mocked(api.searchNodes).mockImplementation(
      () => new Promise<SearchResult>((resolve) => resolvers.push(resolve)),
    )
    await renderView(api)
    type('old')
    await waitFor(() => expect(resolvers).toHaveLength(1))
    type('new')
    await waitFor(() => expect(resolvers).toHaveLength(2))
    resolvers[1]!(result(['newer.txt']))
    await screen.findByRole('row', { name: /newer\.txt/ })
    resolvers[0]!(result(['older.txt']))
    await act(() => Promise.resolve())
    expect(screen.queryByRole('row', { name: /older\.txt/ })).toBeNull()
    expect(screen.getByRole('row', { name: /newer\.txt/ })).toBeInTheDocument()
  })

  it('shows the "no longer exists" message for null and Try again for a failed request', async () => {
    const api = createFakeApi()
    vi.mocked(api.searchNodes).mockResolvedValueOnce(null)
    await renderView(api)
    type('a')
    expect(await screen.findByText(GONE_MESSAGE)).toBeInTheDocument()

    vi.mocked(api.searchNodes).mockRejectedValueOnce(new Error('worker died'))
    type('ab')
    expect(await screen.findByText(LOAD_ERROR_TEXT)).toBeInTheDocument()
    expect(screen.queryByText(GONE_MESSAGE)).toBeNull()
    fireEvent.click(screen.getByRole('button', { name: 'Try again' }))
    await screen.findByRole('row', { name: /movie\.mp4/ })
  })

  it('Delete sends the selected rows to the Recycle Bin and Shift+Delete deletes for good', async () => {
    const { api } = await renderView()
    act(() => api.emitScanDone(makeDone())) // Delete does nothing while a scan runs
    type('mov')
    const movie = await screen.findByRole('row', { name: /movie\.mp4/ })
    fireEvent.click(movie)
    fireEvent.keyDown(movie, { key: 'Delete' })
    await waitFor(() => expect(api.deleteNodes).toHaveBeenCalledTimes(1))
    expect(api.deleteNodes).toHaveBeenLastCalledWith(expect.any(String), ['f1'], false)
    await waitFor(() => expect(api.deleteNodes).toHaveBeenCalledTimes(1))
    fireEvent.keyDown(movie, { key: 'Delete', shiftKey: true })
    await waitFor(() => expect(api.deleteNodes).toHaveBeenCalledTimes(2))
    expect(api.deleteNodes).toHaveBeenLastCalledWith(expect.any(String), ['f1'], true)
  })

  it('right-click opens the Explorer menu for the row', async () => {
    const { api } = await renderView()
    type('mov')
    fireEvent.contextMenu(await screen.findByRole('row', { name: /movie\.mp4/ }))
    await waitFor(() => expect(api.showContextMenu).toHaveBeenCalled())
    expect(vi.mocked(api.showContextMenu).mock.calls[0]![1]).toEqual(['f1'])
  })

  it('the criteria reset with a new scan', async () => {
    const { workspace } = await renderView()
    act(() => workspace.getState().setSearch({ text: 'abc', show: 'files' }))
    await act(() => workspace.getState().startScan('D:\\'))
    expect(workspace.getState().search).toEqual(EMPTY_SEARCH)
  })

  it('openSearch (Ctrl+F) focuses the text box once, and the box is not focused before', async () => {
    const { workspace } = await renderView()
    expect(box()).not.toHaveFocus()
    act(() => workspace.getState().openSearch())
    await waitFor(() => expect(box()).toHaveFocus())
    expect(workspace.getState().searchFocusPending).toBe(false)
  })

  it('never deletes a row that has left the results', async () => {
    const api = createFakeApi()
    await renderView(api)
    act(() => api.emitScanDone(makeDone()))
    type('mov')
    fireEvent.click(await screen.findByRole('row', { name: /movie\.mp4/ }))
    vi.mocked(api.searchNodes).mockResolvedValue(result(['other.txt']))
    type('oth')
    const other = await screen.findByRole('row', { name: /other\.txt/ })
    fireEvent.keyDown(other, { key: 'Delete' })
    fireEvent.keyDown(other, { key: 'Delete', shiftKey: true })
    await act(() => Promise.resolve())
    expect(api.deleteNodes).not.toHaveBeenCalled()
  })
})

it('shows the fields, the options and the match count in Vietnamese', async () => {
  await renderView(createVietnameseApi())
  expect(screen.getByRole('textbox', { name: 'Tìm theo tên' })).toBeInTheDocument()
  for (const name of ['Kích thước tối thiểu', 'Loại', 'Độ tuổi', 'Hiển thị']) {
    expect(screen.getByRole('combobox', { name })).toBeInTheDocument()
  }
  expect(screen.getByRole('option', { name: 'Tệp và thư mục' })).toBeInTheDocument()
  fireEvent.change(screen.getByRole('textbox', { name: 'Tìm theo tên' }), {
    target: { value: 'mp4' },
  })
  expect(await screen.findByRole('status')).toHaveTextContent(/^\d+ kết quả$/)
})

it('shows the empty states in Vietnamese', async () => {
  const api = createVietnameseApi()
  vi.mocked(api.searchNodes).mockResolvedValue({ rows: [], total: 0 })
  await renderView(api)
  expect(
    screen.getByText('Nhập tên hoặc chọn bộ lọc để tìm trong thư mục này.'),
  ).toBeInTheDocument()
  fireEvent.change(screen.getByRole('textbox', { name: 'Tìm theo tên' }), {
    target: { value: 'zzz' },
  })
  expect(await screen.findByText('Không có kết quả nào khớp.')).toBeInTheDocument()
})
