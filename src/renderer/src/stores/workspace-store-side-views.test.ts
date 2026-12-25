import { describe, expect, it, vi } from 'vitest'
import { MAX_CLIPBOARD_TEXT } from '@shared/ipc-contract'
import { createFakeApi, TEST_AGE, TEST_TOP_FILES, TEST_TYPES } from '../test/fake-api'
import { CSV_TOO_LARGE_MESSAGE, createWorkspaceStore } from './workspace-store'

async function scanning(api = createFakeApi()) {
  const store = createWorkspaceStore(api)
  await store.getState().startScan('D:\\')
  return { api, store }
}

describe('the bottom pane tabs', () => {
  it('starts on the treemap, shown', () => {
    const store = createWorkspaceStore(createFakeApi())
    expect(store.getState()).toMatchObject({ paneTab: 'treemap', treemapVisible: true })
  })

  it('setPaneTab shows that view and the pane', () => {
    const store = createWorkspaceStore(createFakeApi())
    store.getState().setTreemapVisible(false)
    store.getState().setPaneTab('types')
    expect(store.getState()).toMatchObject({ paneTab: 'types', treemapVisible: true })
  })

  it('togglePane hides the pane when it already shows that view, else shows the view', () => {
    const store = createWorkspaceStore(createFakeApi())
    store.getState().togglePane('treemap')
    expect(store.getState().treemapVisible).toBe(false)
    store.getState().togglePane('top')
    expect(store.getState()).toMatchObject({ paneTab: 'top', treemapVisible: true })
    store.getState().togglePane('age')
    expect(store.getState()).toMatchObject({ paneTab: 'age', treemapVisible: true })
    store.getState().togglePane('age')
    expect(store.getState().treemapVisible).toBe(false)
  })
})

describe('the Top files filter', () => {
  it('showTopFiles narrows the list and shows Top files; null lifts it and stays where it is', () => {
    const store = createWorkspaceStore(createFakeApi())
    expect(store.getState().topFilter).toBeNull()
    store.getState().showTopFiles({ by: 'ext', ext: 'mp4' })
    expect(store.getState()).toMatchObject({
      topFilter: { by: 'ext', ext: 'mp4' },
      paneTab: 'top',
      treemapVisible: true,
    })
    store.getState().setPaneTab('types')
    store.getState().showTopFiles(null)
    expect(store.getState()).toMatchObject({ topFilter: null, paneTab: 'types' })
  })

  it('is sent with the Top files request and dropped by a new scan', async () => {
    const { api, store } = await scanning()
    store.getState().showTopFiles({ by: 'age', bucket: 'years-2-5' })
    await store.getState().fetchTopFiles()
    expect(api.getTopFiles).toHaveBeenLastCalledWith('scan-1', 'd0', 'size', {
      by: 'age',
      bucket: 'years-2-5',
    })
    await store.getState().startScan('D:\\')
    expect(store.getState().topFilter).toBeNull()
  })
})

describe('the duplicate search', () => {
  const RESULT = { groups: [], groupCount: 0, wastedBytes: 0 }
  const finished = async (api = createFakeApi()) => {
    const utils = await scanning(api)
    api.emitScanDone({
      scanId: 'scan-1',
      status: 'complete',
      files: 1,
      folders: 1,
      bytes: 1,
      allocatedBytes: 1,
      elapsedMs: 1,
      errors: [],
      errorCount: 0,
    })
    return utils
  }

  it('does nothing before a scan and during one', async () => {
    const idle = createWorkspaceStore(createFakeApi())
    await idle.getState().findDuplicates()
    expect(idle.getState().duplicates).toEqual({ status: 'idle' })
    const { api, store } = await scanning()
    await store.getState().findDuplicates()
    expect(api.findDuplicates).not.toHaveBeenCalled()
  })

  it('searches the treemap folder of the finished scan and keeps the answer', async () => {
    const { api, store } = await finished()
    await store.getState().findDuplicates()
    expect(api.findDuplicates).toHaveBeenCalledWith('scan-1', 'd0')
    expect(store.getState().duplicates).toEqual({
      status: 'done',
      scanId: 'scan-1',
      nodeId: 'd0',
      result: RESULT,
    })
  })

  it('is gone on a null answer and an error on a failed call', async () => {
    const gone = await finished(createFakeApi({ findDuplicates: vi.fn(async () => null) }))
    await gone.store.getState().findDuplicates()
    expect(gone.store.getState().duplicates).toMatchObject({ status: 'gone' })
    const failed = await finished(
      createFakeApi({
        findDuplicates: vi.fn(async () => {
          throw new Error('busy')
        }),
      }),
    )
    await failed.store.getState().findDuplicates()
    expect(failed.store.getState().duplicates).toMatchObject({ status: 'error' })
  })

  it('stops a running search, ignores its late answer, and forgets it on a new scan', async () => {
    let answer: (result: typeof RESULT) => void = () => undefined
    const api = createFakeApi({
      findDuplicates: vi.fn(
        () =>
          new Promise<typeof RESULT>((resolve) => {
            answer = resolve
          }),
      ),
    })
    const { store } = await finished(api)
    const running = store.getState().findDuplicates()
    expect(store.getState().duplicates).toMatchObject({ status: 'running' })
    await store.getState().cancelDuplicates()
    expect(api.cancelDuplicates).toHaveBeenCalledWith('scan-1')
    expect(store.getState().duplicates).toMatchObject({ status: 'stopped' })
    answer(RESULT)
    await running
    expect(store.getState().duplicates).toMatchObject({ status: 'stopped' })

    await store.getState().cancelDuplicates() // nothing running: no second call
    expect(api.cancelDuplicates).toHaveBeenCalledTimes(1)
    await store.getState().startScan('D:\\')
    expect(store.getState().duplicates).toEqual({ status: 'idle' })
  })
})

describe('the chart toggle', () => {
  it('starts shown and toggles for the Types and Age views together', () => {
    const store = createWorkspaceStore(createFakeApi())
    expect(store.getState().chartVisible).toBe(true)
    store.getState().toggleChart()
    expect(store.getState().chartVisible).toBe(false)
    store.getState().toggleChart()
    expect(store.getState().chartVisible).toBe(true)
  })
})

describe('fetching the side views', () => {
  it('asks for the treemap folder of the current scan, with the Mode for Top files', async () => {
    const { api, store } = await scanning()
    expect(await store.getState().fetchTopFiles()).toEqual(TEST_TOP_FILES)
    expect(api.getTopFiles).toHaveBeenLastCalledWith('scan-1', 'd0', 'size', null)
    store.getState().setMode('allocated')
    store.getState().select('d1')
    await store.getState().fetchTopFiles()
    expect(api.getTopFiles).toHaveBeenLastCalledWith('scan-1', 'd1', 'allocated', null)
    expect(await store.getState().fetchTypes()).toEqual(TEST_TYPES)
    expect(api.getTypeBreakdown).toHaveBeenLastCalledWith('scan-1', 'd1')
    expect(await store.getState().fetchAges()).toEqual(TEST_AGE)
    expect(api.getAgeBreakdown).toHaveBeenLastCalledWith('scan-1', 'd1')
  })

  it('asks what changed for the current scan, and answers null before a scan', async () => {
    expect(await createWorkspaceStore(createFakeApi()).getState().fetchChanges()).toBeNull()
    const { api, store } = await scanning()
    expect(await store.getState().fetchChanges()).toEqual({ kind: 'first' })
    expect(api.getChanges).toHaveBeenLastCalledWith('scan-1')
  })

  it('answers null before a scan and when the node is gone', async () => {
    const idle = createWorkspaceStore(createFakeApi())
    expect(await idle.getState().fetchTopFiles()).toBeNull()
    expect(await idle.getState().fetchTypes()).toBeNull()
    expect(await idle.getState().fetchAges()).toBeNull()

    const gone = await scanning(createFakeApi({ getTypeBreakdown: vi.fn(async () => null) }))
    expect(await gone.store.getState().fetchTypes()).toBeNull()
  })

  it('lets a failed call reject, so a view can tell "failed" from "gone"', async () => {
    const broken = await scanning(
      createFakeApi({
        getTopFiles: vi.fn(async () => {
          throw new Error('scanner busy')
        }),
      }),
    )
    await expect(broken.store.getState().fetchTopFiles()).rejects.toThrow('scanner busy')
  })

  it('loadTypeIcons asks for the keys, and answers empty for no keys or a failed call', async () => {
    const image = { small: 'data:image/png;base64,AA==', large: 'data:image/png;base64,BB==' }
    const api = createFakeApi({ getTypeIcons: vi.fn(async () => ({ 'ext:jpg': image })) })
    const store = createWorkspaceStore(api)
    expect(await store.getState().loadTypeIcons(['ext:jpg'])).toEqual({ 'ext:jpg': image })
    expect(api.getTypeIcons).toHaveBeenCalledWith(['ext:jpg'])
    expect(await store.getState().loadTypeIcons([])).toEqual({})
    expect(api.getTypeIcons).toHaveBeenCalledTimes(1)
    const failing = createWorkspaceStore(
      createFakeApi({
        getTypeIcons: vi.fn(async () => {
          throw new Error('no icons')
        }),
      }),
    )
    expect(await failing.getState().loadTypeIcons(['file'])).toEqual({})
  })
})

describe('copyCsv', () => {
  it('sends the text to main and announces the row count', async () => {
    const { api, store } = await scanning()
    await store.getState().copyCsv('Name\r\na\r\n', 1)
    expect(api.copyText).toHaveBeenCalledWith('Name\r\na\r\n')
    expect(store.getState().announcement).toBe('Copied 1 row.')
    await store.getState().copyCsv('Name\r\na\r\nb\r\n', 2)
    expect(store.getState().announcement).toBe('Copied 2 rows.')
  })

  it('refuses text over the limit without calling main', async () => {
    const { api, store } = await scanning()
    await store.getState().copyCsv('x'.repeat(MAX_CLIPBOARD_TEXT + 1), 5000)
    expect(api.copyText).not.toHaveBeenCalled()
    expect(store.getState().announcement).toBe(CSV_TOO_LARGE_MESSAGE)
  })

  it('shows the error banner when main refuses', async () => {
    const { store } = await scanning(
      createFakeApi({
        copyText: vi.fn(async () => {
          throw new Error("Error invoking remote method 'clipboard:copy-text': Error: no")
        }),
      }),
    )
    await store.getState().copyCsv('a', 1)
    expect(store.getState().banner).toMatchObject({ tone: 'error' })
  })
})
