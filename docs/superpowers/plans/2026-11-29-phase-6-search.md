# Phase 6: Search Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Add a Search tab to the bottom pane that finds files and folders below the pane's folder by name, minimum size, type, age and kind.

**Architecture:** The scanner worker walks every folder and file below the pane folder once per query, keeps the 1,000 biggest matches with a shared top-N min-heap (also used by Top files) and counts all matches. The query travels worker, `scanner-protocol`, main IPC (`side:search`, criteria validated at the boundary), preload and renderer, exactly like `side:top-files`. A `SearchView` component debounces edits, drops stale answers and reuses the Explorer menu, Copy as CSV and Delete paths.

**Tech Stack:** Electron 45, React 19, TypeScript, Tailwind 4, Zustand 5, vitest, Playwright.

Spec: [Phase 6: Search design](../specs/2026-11-29-phase-6-search-design.md). Style reference: [Phase 4 plan](2026-11-28-phase-4-side-views.md).

## Global Constraints

- Run vitest through PowerShell, never Git Bash (its setup breaks): `powershell.exe -NoProfile -Command "npx vitest run <path>"`. Whole suite: `powershell.exe -NoProfile -Command "npm test"`. Perf: `powershell.exe -NoProfile -Command "npm run test:perf"`. Types: `powershell.exe -NoProfile -Command "npm run typecheck"`. Lint: `powershell.exe -NoProfile -Command "npm run lint"`.
- The shell has `ELECTRON_RUN_AS_NODE=1`. Unset it before any Electron or e2e run (`unset ELECTRON_RUN_AS_NODE` in Git Bash, `Remove-Item Env:ELECTRON_RUN_AS_NODE` in PowerShell). E2E: `unset ELECTRON_RUN_AS_NODE && npx electron-vite build && npx playwright test e2e/side-views.spec.ts`.
- Repo text (code, comments, docs, UI copy, commits) is English. Never name a competitor product.
- Commits carry no AI trailer, no Co-Authored-By line and no "Generated with" footer (the owner forbids it). This overrides any tool default.
- UI copy: sentence case, curly apostrophes (see `LOAD_ERROR_TEXT` = `'Couldn’t load this view.'`), "Try again" for retry.
- Scope (spec §1): search by name only. No regex, no full-path matching, no history, no in-tree filtering, no separate export. Min size units: 1 MB = 1,048,576 bytes, measured in the current size mode (allocated size in Allocated mode, logical size otherwise).
- Name matching ignores case. Without `*` or `?` the text matches anywhere in the name. With either, it is a wildcard over the whole name (`*` any run, `?` one character); every other character is literal.
- Results: biggest first by the size the Min size filter uses, ties by scan order, capped at 1,000 rows (`TOP_FILES_LIMIT`). Status line: "1,234 matches" or "Showing 1,000 of 12,345 matches".
- Search text is at most 260 characters. Main rejects criteria whose text is longer or whose select values are outside their allowed sets, like other bad IPC input (`InvalidIpcArgumentsError`).
- Perf budget: a search over a 2,000,000-file store finishes in under 500 ms.
- Each task ends with its tests green, `npm run typecheck` and `npm run lint` clean for the touched files, and one commit.

## File Structure

| File                                                                                                                | Change                                                                                                       |
| ------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------ |
| `src/shared/tree-types.ts`                                                                                          | add `SearchCriteria`, `SearchRow`, `SearchResult`                                                            |
| `src/shared/search-criteria.ts` (new)                                                                               | option lists, `EMPTY_SEARCH`, `hasSearchCriteria`, `parseSearchCriteria` (one validator for worker and main) |
| `src/worker/scanner/side-views.ts`                                                                                  | shared top-N heap, `searchNodes`, `SideViews.search`                                                         |
| `src/shared/scanner-protocol.ts`, `src/worker/scanner/scanner-host.ts`                                              | `search` query                                                                                               |
| `src/shared/ipc-contract.ts`, `src/main/ipc/parse-args.ts`, `src/main/ipc/tree-handlers.ts`, `src/preload/index.ts` | `side:search`, `searchNodes`                                                                                 |
| `src/renderer/src/stores/workspace-store.ts`                                                                        | `PaneTab` + `'search'`, `search` criteria, `openSearch`, `fetchSearch`, `deleteIds`                          |
| `src/renderer/src/components/SearchView.tsx` (new)                                                                  | the view                                                                                                     |
| `src/renderer/src/lib/use-search-shortcut.ts` (new)                                                                 | Ctrl+F                                                                                                       |
| `SideViewTabs.tsx`, `PaneView.tsx`, `App.tsx`                                                                       | wiring                                                                                                       |

---

### Task 1: Worker search and shared top-N heap (complete code, Haiku)

**Files:**

- Modify: `src/shared/tree-types.ts` (after `TopFileRow`, about line 210)
- Modify: `src/worker/scanner/side-views.ts`
- Test: `src/worker/scanner/side-views.test.ts`, `src/worker/scanner/tree-store.perf.test.ts`

**Interfaces:**

- Produces (`tree-types.ts`):
  `SearchCriteria`, `SearchRow` (extends `TopFileRow`, adds `isFolder: boolean`; id is `d<n>` or `f<n>`), `SearchResult { rows: SearchRow[]; total: number }`.
- Produces (`side-views.ts`):
  `searchNodes(store: TreeStore, folder: number, criteria: SearchCriteria, rankBy: 'size' | 'allocated', limit: number, nowMs: number): SearchResult`
  `globMatch(pattern: string, name: string): boolean` (both already lower case)
  `SideViews.search(nodeId: NodeId, mode: SizeMode, criteria: SearchCriteria): SearchResult | null`
- `topFiles(store, folder, rankBy, limit)` keeps its signature and its output.

- [ ] **Step 1: Add the shared types**

In `src/shared/tree-types.ts`, directly after the `TopFileRow` interface:

```ts
/** What the Search view asks for. Allowed values are listed in `search-criteria.ts`. */
export interface SearchCriteria {
  /** At most 260 characters. Matched against the name, ignoring case; `*` and `?` make a wildcard. */
  text: string
  /** Smallest size in bytes (0 = any), in the current size mode. */
  minBytes: 0 | 1048576 | 10485760 | 104857600 | 1073741824
  /** A type other than `all` matches files only. */
  category: FileCategory | 'all'
  /** Modified more than this many days ago (0 = any). Edges match `AGE_EDGES_DAYS`. */
  olderThanDays: 0 | 30 | 91 | 182 | 365 | 730 | 1826
  show: 'all' | 'files' | 'folders'
}

/** One row of the Search view: a file or a folder. */
export interface SearchRow extends TopFileRow {
  isFolder: boolean
}

export interface SearchResult {
  /** Up to `TOP_FILES_LIMIT` rows, biggest first. */
  rows: SearchRow[]
  /** Every match, also the ones past the cap. */
  total: number
}
```

- [ ] **Step 2: Write the failing worker tests**

In `src/worker/scanner/side-views.test.ts`: extend the imports to `import { ageBreakdown, globMatch, rankByOf, searchNodes, SideViews, topFiles, typeBreakdown } from './side-views'` and `import type { SearchCriteria } from '@shared/tree-types'` (merge with the existing `@shared/tree-types` import), then append:

```ts
const BASE: SearchCriteria = {
  text: '',
  minBytes: 0,
  category: 'all',
  olderThanDays: 0,
  show: 'all',
}
const search = (
  store: TreeStore,
  over: Partial<SearchCriteria>,
  limit = 100,
  folder = 0,
  rankBy: 'size' | 'allocated' = 'size',
) => searchNodes(store, folder, { ...BASE, ...over }, rankBy, limit, NOW)

describe('globMatch', () => {
  it('matches the whole name with * and ?', () => {
    expect(globMatch('*.jpg', 'mid.jpg')).toBe(true)
    expect(globMatch('mi?.jpg', 'mid.jpg')).toBe(true)
    expect(globMatch('mi?', 'mid.jpg')).toBe(false)
    expect(globMatch('*', '')).toBe(true)
    expect(globMatch('a*b*c', 'axxbyyc')).toBe(true)
    expect(globMatch('a*b*c', 'axxbyy')).toBe(false)
  })

  it('stays fast on a pattern built to make a regular expression backtrack', () => {
    const started = performance.now()
    expect(globMatch('*a*a*a*a*a*a*a*a*a*a*b', 'a'.repeat(200))).toBe(false)
    expect(performance.now() - started).toBeLessThan(50)
  })
})

describe('searchNodes', () => {
  it('matches a substring ignoring case, for files and folders', () => {
    const { store } = sample()
    expect(ids(search(store, { text: 'MID' }).rows)).toEqual(['f1'])
    expect(ids(search(store, { text: 'jpg' }).rows)).toEqual(['f1', 'f2'])
    expect(ids(search(store, { text: 'b' }).rows)).toEqual(['d2', 'f0', 'f4'])
  })

  it('treats * and ? as a wildcard over the whole name', () => {
    const { store } = sample()
    expect(ids(search(store, { text: '*.JPG' }).rows)).toEqual(['f1', 'f2'])
    expect(ids(search(store, { text: 'big.mp?' }).rows)).toEqual(['f0'])
    expect(search(store, { text: 'mi?' }).rows).toEqual([])
  })

  it('takes every other character literally', () => {
    const store = new TreeStore(ROOT, 1024)
    store.file(0, 10, 'a+b(1).txt', NOW)
    store.file(0, 20, 'aab.txt', NOW)
    store.file(0, 30, 'x[1].txt', NOW)
    expect(ids(search(store, { text: 'a+b' }).rows)).toEqual(['f0'])
    expect(ids(search(store, { text: '(1)' }).rows)).toEqual(['f0'])
    expect(ids(search(store, { text: '[1]' }).rows)).toEqual(['f2'])
    expect(ids(search(store, { text: 'a.b' }).rows)).toEqual([])
    expect(ids(search(store, { text: 'x[?].txt' }).rows)).toEqual(['f2'])
  })

  it('filters by size in the ranking size, and ranks by it', () => {
    const { store } = sample()
    expect(ids(search(store, { minBytes: 1048576 }).rows)).toEqual([])
    const big = new TreeStore(ROOT, 4096)
    big.file(0, 2 * 1048576, 'a.bin', NOW)
    big.file(0, 100, 'b.bin', NOW) // 4096 allocated
    expect(ids(search(big, { minBytes: 1048576 }).rows)).toEqual(['f0'])
    expect(ids(search(big, {}, 100, 0, 'allocated').rows)).toEqual(['f0', 'f1'])
    const clustered = new TreeStore(ROOT, 1048576)
    clustered.file(0, 100, 'c.bin', NOW) // 1 MB allocated
    expect(ids(search(clustered, { minBytes: 1048576 }, 100, 0, 'size').rows)).toEqual([])
    expect(ids(search(clustered, { minBytes: 1048576 }, 100, 0, 'allocated').rows)).toEqual(['f0'])
  })

  it('filters by type (files only) and by Show', () => {
    const { store } = sample()
    expect(ids(search(store, { category: 'image' }).rows)).toEqual(['f1', 'f2'])
    expect(ids(search(store, { category: 'video', show: 'folders' }).rows)).toEqual([])
    expect(ids(search(store, { show: 'folders' }).rows)).toEqual(['d1', 'd2', 'd3'])
    expect(ids(search(store, { show: 'files', minBytes: 0 }).rows)).toEqual([
      'f0',
      'f4',
      'f1',
      'f2',
      'f3',
    ])
  })

  it('puts folders before files of the same size and ties by scan order', () => {
    const { store } = sample()
    const all = search(store, {}).rows
    expect(ids(all)).toEqual(['d1', 'd2', 'f0', 'f4', 'f1', 'f2', 'd3', 'f3'])
    expect(all.filter((row) => row.isFolder).map((row) => row.name)).toEqual(['A', 'B', 'C'])
  })

  it('filters by age with the unknown date counting as oldest', () => {
    const store = new TreeStore(ROOT, 1024)
    store.file(0, 10, 'new.txt', NOW - 5 * DAY)
    store.file(0, 20, 'mid.txt', NOW - 100 * DAY)
    store.file(0, 30, 'old.txt', NOW - 800 * DAY)
    store.file(0, 40, 'unknown.txt', 0)
    expect(ids(search(store, { olderThanDays: 30 }).rows)).toEqual(['f3', 'f2', 'f1'])
    expect(ids(search(store, { olderThanDays: 182 }).rows)).toEqual(['f3', 'f2'])
    expect(ids(search(store, { olderThanDays: 1826 }).rows)).toEqual(['f3'])
  })

  it('combines filters and searches only below the folder, not the folder itself', () => {
    const { store, a } = sample()
    expect(ids(search(store, {}, 100, a).rows)).toEqual(['d2', 'f0', 'f1', 'f2'])
    expect(ids(search(store, { text: 'jpg', minBytes: 0, show: 'files' }, 100, a).rows)).toEqual([
      'f1',
      'f2',
    ])
  })

  it('caps the rows and still counts every match', () => {
    const { store } = sample()
    const result = search(store, { show: 'files' }, 2)
    expect(ids(result.rows)).toEqual(['f0', 'f4'])
    expect(result.total).toBe(5)
    expect(search(store, { show: 'files' }, 0)).toEqual({ rows: [], total: 5 })
  })

  it('fills the row fields of a file and of a folder', () => {
    const { store } = sample()
    const rows = search(store, { text: 'big' }).rows
    expect(rows[0]).toMatchObject({
      id: 'f0',
      name: 'big.MP4',
      folder: `${ROOT}\\A`,
      size: 3000,
      isFolder: false,
    })
    const folder = search(store, { text: 'A', show: 'folders' }).rows[0]
    expect(folder).toMatchObject({ id: 'd1', name: 'A', folder: ROOT, size: 6000, isFolder: true })
  })
})

describe('SideViews.search', () => {
  it('answers through the cache and gives null for a node that is gone', () => {
    const { store } = sample()
    const views = new SideViews(store, () => NOW)
    const first = views.search('d0', 'size', { ...BASE, text: 'jpg' })
    expect(first?.total).toBe(2)
    expect(views.search('d0', 'size', { ...BASE, text: 'jpg' })).toBe(first)
    expect(views.search('d0', 'size', { ...BASE, text: 'tiny' })?.total).toBe(1)
    expect(views.search('d99', 'size', BASE)).toBeNull()
  })
})
```

Note on `sample()` ids: folders are `d1` A, `d2` B, `d3` C; files `f0`..`f4` as in the sample's header comment. Folder sizes: A 6000, B 3000, C 10.

- [ ] **Step 3: Run the tests to verify they fail**

Run: `powershell.exe -NoProfile -Command "npx vitest run src/worker/scanner/side-views.test.ts"`
Expected: FAIL (`searchNodes`/`globMatch` are not exported).

- [ ] **Step 4: Implement the heap refactor and the search**

In `src/worker/scanner/side-views.ts`:

1. Add `FileCategory`-free imports: extend the `@shared/tree-types` import with `type NodeId`-style names that are missing: `type SearchCriteria`, `type SearchResult`, `type SearchRow` (keep alphabetical).

2. Replace the whole `topFiles` function (from its doc comment through its closing brace) with the code below. Keep `forEachFile` as it is, and add `forEachFolder` after it.

```ts
/**
 * Calls `visit` for every folder below `folder` (not `folder` itself). The root loops over all
 * folders instead of walking.
 */
function forEachFolder(store: TreeStore, folder: number, visit: (folder: number) => void): void {
  if (folder === 0) {
    for (let index = 1; index < store.folderLength; index += 1) {
      if (store.isLiveFolder(index)) visit(index)
    }
    return
  }
  const pending = [...store.childFolders(folder)]
  for (let next = pending.pop(); next !== undefined; next = pending.pop()) {
    visit(next)
    for (const child of store.childFolders(next)) pending.push(child)
  }
}

/**
 * A min-heap of the `limit` best items (bigger `value` is better; equal values keep the smaller
 * item number, which is the one scanned first), so memory stays small however many are offered.
 * `sorted()` gives them best first.
 */
function topN(limit: number, value: (item: number) => number) {
  /** True when `a` ranks below `b`. */
  const worse = (a: number, b: number) => {
    const diff = value(a) - value(b)
    return diff !== 0 ? diff < 0 : a > b
  }
  const heap: number[] = []
  const swap = (i: number, j: number) => {
    const held = heap[i] as number
    heap[i] = heap[j] as number
    heap[j] = held
  }
  const siftUp = (from: number) => {
    for (let i = from; i > 0;) {
      const parent = (i - 1) >> 1
      if (!worse(heap[i] as number, heap[parent] as number)) return
      swap(i, parent)
      i = parent
    }
  }
  const siftDown = (from: number) => {
    for (let i = from; ;) {
      let lowest = i
      const left = 2 * i + 1
      const right = left + 1
      if (left < heap.length && worse(heap[left] as number, heap[lowest] as number)) lowest = left
      if (right < heap.length && worse(heap[right] as number, heap[lowest] as number))
        lowest = right
      if (lowest === i) return
      swap(i, lowest)
      i = lowest
    }
  }
  return {
    offer(item: number): void {
      if (limit <= 0) return
      if (heap.length < limit) {
        heap.push(item)
        siftUp(heap.length - 1)
      } else if (worse(heap[0] as number, item)) {
        heap[0] = item
        siftDown(0)
      }
    },
    sorted(): number[] {
      return heap.sort((a, b) => (worse(a, b) ? 1 : worse(b, a) ? -1 : 0))
    },
  }
}

/** The row of one file; `folders` caches folder paths between calls. */
function fileRow(store: TreeStore, file: number, folders: Map<number, string>): TopFileRow {
  const parent = store.fileParent(file)
  let path = folders.get(parent)
  if (path === undefined) {
    path = store.folderPath(parent)
    folders.set(parent, path)
  }
  return {
    id: `f${file}`,
    name: store.fileName(file),
    folder: path,
    size: store.fileSize(file),
    allocated: store.fileAllocated(file),
    modifiedMs: store.fileModified(file),
  }
}

/**
 * The `limit` biggest files below `folder`, biggest first; equal sizes keep the file that was
 * scanned first.
 */
export function topFiles(
  store: TreeStore,
  folder: number,
  rankBy: 'size' | 'allocated',
  limit: number,
): TopFileRow[] {
  const best = topN(limit, (file) =>
    rankBy === 'allocated' ? store.fileAllocated(file) : store.fileSize(file),
  )
  forEachFile(store, folder, best.offer)
  const folders = new Map<number, string>()
  return best.sorted().map((file) => fileRow(store, file, folders))
}

/**
 * Whether `name` fits `pattern`, where `*` is any run of characters and `?` one character. Both
 * are already lower case. Walks the name once with one saved star, so a pattern full of stars
 * cannot make it backtrack for long (a regular expression could).
 */
export function globMatch(pattern: string, name: string): boolean {
  let p = 0
  let n = 0
  let star = -1
  let mark = 0
  while (n < name.length) {
    const c = pattern[p]
    if (c === '*') {
      star = p
      p += 1
      mark = n
    } else if (c !== undefined && (c === '?' || c === name[n])) {
      p += 1
      n += 1
    } else if (star !== -1) {
      p = star + 1
      mark += 1
      n = mark
    } else return false
  }
  while (pattern[p] === '*') p += 1
  return p === pattern.length
}

/**
 * Every folder and file below `folder` that passes all of `criteria`: the `limit` biggest in
 * `rankBy` size (folders before files of the same size, then scan order) and the number of all
 * matches. A folder's age is its rolled-up modified time; an unknown time (0) counts as oldest.
 */
export function searchNodes(
  store: TreeStore,
  folder: number,
  criteria: SearchCriteria,
  rankBy: 'size' | 'allocated',
  limit: number,
  nowMs: number,
): SearchResult {
  const lower = criteria.text.toLowerCase()
  const wildcard = lower.includes('*') || lower.includes('?')
  const nameFits = (name: string) => {
    if (lower === '') return true
    const folded = name.toLowerCase()
    return wildcard ? globMatch(lower, folded) : folded.includes(lower)
  }
  const allocated = rankBy === 'allocated'
  const oldestMs = nowMs - criteria.olderThanDays * DAY_MS
  const oldEnough = (modifiedMs: number) =>
    criteria.olderThanDays === 0 || modifiedMs === 0 || modifiedMs <= oldestMs
  const categoryIndex =
    criteria.category === 'all' ? -1 : FILE_CATEGORIES.indexOf(criteria.category)
  // Files are numbered after the folders, so both fit one heap and folders win a tie.
  const offset = store.folderLength
  const sizeOf = (item: number) =>
    item < offset
      ? allocated
        ? store.folderAllocated(item)
        : store.folderSize(item)
      : allocated
        ? store.fileAllocated(item - offset)
        : store.fileSize(item - offset)
  const best = topN(limit, sizeOf)
  let total = 0
  if (criteria.show !== 'files' && criteria.category === 'all') {
    forEachFolder(store, folder, (index) => {
      if (
        sizeOf(index) < criteria.minBytes ||
        !oldEnough(store.folderModified(index)) ||
        !nameFits(store.folderName(index))
      )
        return
      total += 1
      best.offer(index)
    })
  }
  if (criteria.show !== 'folders') {
    forEachFile(store, folder, (file) => {
      if (
        sizeOf(offset + file) < criteria.minBytes ||
        (categoryIndex !== -1 && store.fileCategoryOf(file) !== categoryIndex) ||
        !oldEnough(store.fileModified(file)) ||
        !nameFits(store.fileName(file))
      )
        return
      total += 1
      best.offer(offset + file)
    })
  }
  const folders = new Map<number, string>()
  const rows = best.sorted().map((item): SearchRow => {
    if (item >= offset) return { ...fileRow(store, item - offset, folders), isFolder: false }
    return {
      id: `d${item}`,
      name: store.folderName(item),
      folder: store.folderPath(store.folderParent(item)),
      size: store.folderSize(item),
      allocated: store.folderAllocated(item),
      modifiedMs: store.folderModified(item),
      isFolder: true,
    }
  })
  return { rows, total }
}
```

3. In `SideViews`, add after `age()`:

```ts
  search(nodeId: NodeId, mode: SizeMode, criteria: SearchCriteria): SearchResult | null {
    const rankBy = rankByOf(mode)
    return this.answer(nodeId, `search:${rankBy}:${JSON.stringify(criteria)}`, (folder) =>
      searchNodes(this.store, folder, criteria, rankBy, TOP_FILES_LIMIT, this.nowMs()),
    )
  }
```

and change the class doc comment "The three side views" to "The side views".

- [ ] **Step 5: Run the worker tests**

Run: `powershell.exe -NoProfile -Command "npx vitest run src/worker/scanner/side-views.test.ts"`
Expected: PASS, including every pre-existing `topFiles` test (the refactor must not change their results). If a search expectation fails only on tie order, re-read `topN`'s `worse` before changing the test: folder items are numbered below file items.

- [ ] **Step 6: Add the perf case**

In `src/worker/scanner/tree-store.perf.test.ts`: add `searchNodes` to the `./side-views` import, add `maxSearchMs: 500,` to `PERF_LIMITS` after `maxSideViewMs` with the comment `/** Phase 6 spec §5: one search over a 2M-file store. */`, and append this `describe` at the end of the file. It builds a 2M-file store from the existing generator by calling `generate()` twice into one store is not possible, so it generates its own flat-shaped store:

```ts
describe('search (2M files)', () => {
  it('searches the root with a wildcard, a size filter and the cap inside the limit', () => {
    const store = new TreeStore('C:\\', 4096, 50 * 1024 ** 3)
    let file = 0
    for (let a = 0; a < 200; a += 1) {
      const top = store.folder(0, `Top folder ${a}`, 1_700_000_000_000)
      for (let b = 0; b < 100; b += 1) {
        const sub = store.folder(top, `Subfolder ${a}-${b}`, 1_700_000_000_000)
        for (let c = 0; c < 100; c += 1) {
          store.file(sub, 1 + (file % 9973) * 1000, flat(`document-${file}.dat`), 1_700_000_000_000)
          file += 1
        }
      }
    }
    expect(file).toBe(2_000_000)
    let total = 0
    const ms = medianMs(() => {
      const result = searchNodes(
        store,
        0,
        {
          text: 'document-1*9.dat',
          minBytes: 1048576,
          category: 'all',
          olderThanDays: 30,
          show: 'all',
        },
        'size',
        TOP_FILES_LIMIT,
        1_800_000_000_000,
      )
      total = result.total
    })
    console.log(`[perf] ${JSON.stringify({ searchMs: ms })}`)
    expect(total).toBeGreaterThan(0)
    expect(ms).toBeLessThanOrEqual(PERF_LIMITS.maxSearchMs)
  }, 120_000)
})
```

If `store.file` takes more memory than the host has for 2M files, drop to 100 top folders only after checking the existing 1M case runs in the same session; the budget stays 500 ms for 2M.

- [ ] **Step 7: Run perf, typecheck, lint**

Run: `powershell.exe -NoProfile -Command "npm run test:perf"` (expect the new case PASS and the other cases unchanged), then `powershell.exe -NoProfile -Command "npm run typecheck:node"` and `powershell.exe -NoProfile -Command "npx eslint src/worker src/shared"`.

- [ ] **Step 8: Commit**

```bash
git add src/shared/tree-types.ts src/worker/scanner/side-views.ts src/worker/scanner/side-views.test.ts src/worker/scanner/tree-store.perf.test.ts
git commit -m "feat(worker): search by name, size, type and age with a shared top-N heap"
```

---

### Task 2: Protocol, IPC, validation and preload (complete code, Haiku)

**Files:**

- Create: `src/shared/search-criteria.ts`, `src/main/ipc/search-args.test.ts`
- Modify: `src/shared/scanner-protocol.ts`, `src/worker/scanner/scanner-host.ts`, `src/shared/ipc-contract.ts`, `src/main/ipc/parse-args.ts`, `src/main/ipc/tree-handlers.ts`, `src/preload/index.ts`, `src/renderer/src/test/fake-api.ts`
- Test: `src/main/ipc/register.test.ts`, `src/preload/index.test.ts`, `src/worker/scanner/scanner-host.test.ts`, `e2e/app.spec.ts`

**Interfaces:**

- Consumes (Task 1): `SearchCriteria`, `SearchResult`, `SideViews.search`.
- Produces:
  `parseSearchCriteria(value: unknown): SearchCriteria | null` and `MAX_SEARCH_TEXT`, `MIN_BYTES_OPTIONS`, `OLDER_THAN_OPTIONS`, `SHOW_OPTIONS`, `EMPTY_SEARCH`, `hasSearchCriteria(c: SearchCriteria): boolean` from `@shared/search-criteria`.
  Query `{ kind: 'search'; scanId; nodeId; mode: SizeMode; criteria: SearchCriteria }` with result `SearchResult | null`.
  Channel `'side:search'`: args `[scanId: string, nodeId: NodeId, mode: SizeMode, criteria: SearchCriteria]`, result `SearchResult | null`.
  Preload / `StorageIqApi`: `searchNodes(scanId: string, nodeId: NodeId, mode: SizeMode, criteria: SearchCriteria): Promise<SearchResult | null>`.
  `searchArgs(args)` in `parse-args.ts`. Fake API: `searchNodes` and `TEST_SEARCH_ROWS`.

- [ ] **Step 1: Write the failing validation tests**

Create `src/main/ipc/search-args.test.ts`:

```ts
import { describe, expect, it } from 'vitest'
import { EMPTY_SEARCH, MAX_SEARCH_TEXT, parseSearchCriteria } from '@shared/search-criteria'
import { InvalidIpcArgumentsError, searchArgs } from './parse-args'

const ok = { ...EMPTY_SEARCH, text: 'photo', minBytes: 10485760, category: 'image', show: 'files' }

describe('parseSearchCriteria', () => {
  it('accepts every allowed value and keeps only the known keys', () => {
    expect(parseSearchCriteria({ ...ok, extra: 1 })).toEqual(ok)
    expect(parseSearchCriteria(EMPTY_SEARCH)).toEqual(EMPTY_SEARCH)
    expect(parseSearchCriteria({ ...ok, olderThanDays: 1826, minBytes: 1073741824 })).not.toBeNull()
    expect(parseSearchCriteria({ ...ok, text: 'x'.repeat(MAX_SEARCH_TEXT) })).not.toBeNull()
  })

  it('rejects text that is too long or not a string', () => {
    expect(parseSearchCriteria({ ...ok, text: 'x'.repeat(MAX_SEARCH_TEXT + 1) })).toBeNull()
    expect(parseSearchCriteria({ ...ok, text: 5 })).toBeNull()
  })

  it('rejects every select value outside its set', () => {
    expect(parseSearchCriteria({ ...ok, minBytes: 5 })).toBeNull()
    expect(parseSearchCriteria({ ...ok, minBytes: '1048576' })).toBeNull()
    expect(parseSearchCriteria({ ...ok, category: 'movies' })).toBeNull()
    expect(parseSearchCriteria({ ...ok, olderThanDays: 31 })).toBeNull()
    expect(parseSearchCriteria({ ...ok, show: 'everything' })).toBeNull()
  })

  it('rejects anything that is not an object', () => {
    for (const value of [null, undefined, 'x', 3, [] as unknown]) {
      expect(parseSearchCriteria(value)).toBeNull()
    }
  })
})

describe('searchArgs', () => {
  it('returns the four arguments', () => {
    expect(searchArgs(['scan-1', 'd1', 'size', ok])).toEqual(['scan-1', 'd1', 'size', ok])
  })

  it('throws InvalidIpcArgumentsError for a wrong count, id, mode or criteria', () => {
    expect(() => searchArgs(['scan-1', 'd1', 'size'])).toThrow(InvalidIpcArgumentsError)
    expect(() => searchArgs(['bad id', 'd1', 'size', ok])).toThrow(InvalidIpcArgumentsError)
    expect(() => searchArgs(['scan-1', 'd1', 'nope', ok])).toThrow(InvalidIpcArgumentsError)
    expect(() => searchArgs(['scan-1', 'd1', 'size', { ...ok, show: 'x' }])).toThrow(
      InvalidIpcArgumentsError,
    )
    expect(() => searchArgs(['scan-1', 'd1', 'size', { ...ok, text: 'x'.repeat(261) }])).toThrow(
      InvalidIpcArgumentsError,
    )
  })
})
```

- [ ] **Step 2: Run to verify it fails**

Run: `powershell.exe -NoProfile -Command "npx vitest run src/main/ipc/search-args.test.ts"`
Expected: FAIL (modules missing).

- [ ] **Step 3: Create the shared criteria module**

Create `src/shared/search-criteria.ts`:

```ts
import { FILE_CATEGORIES, type SearchCriteria } from './tree-types'

/** Longest search text, in characters. */
export const MAX_SEARCH_TEXT = 260
/** Min size choices in bytes: Any, 1 MB, 10 MB, 100 MB, 1 GB. */
export const MIN_BYTES_OPTIONS = [0, 1048576, 10485760, 104857600, 1073741824] as const
/** Age choices in days (0 = Any); the edges the Age view uses. */
export const OLDER_THAN_OPTIONS = [0, 30, 91, 182, 365, 730, 1826] as const
export const SHOW_OPTIONS = ['all', 'files', 'folders'] as const

/** No text and no filter: the Search view runs nothing. */
export const EMPTY_SEARCH: SearchCriteria = {
  text: '',
  minBytes: 0,
  category: 'all',
  olderThanDays: 0,
  show: 'all',
}

/** Whether the criteria ask for anything (an empty box with every filter off does not). */
export function hasSearchCriteria(criteria: SearchCriteria): boolean {
  return (
    criteria.text !== '' ||
    criteria.minBytes !== 0 ||
    criteria.category !== 'all' ||
    criteria.olderThanDays !== 0 ||
    criteria.show !== 'all'
  )
}

/**
 * The criteria in `value`, or null when anything is missing, too long or outside its allowed set.
 * Main uses it at the IPC boundary and the scanner again on the query it receives.
 */
export function parseSearchCriteria(value: unknown): SearchCriteria | null {
  if (typeof value !== 'object' || value === null || Array.isArray(value)) return null
  const { text, minBytes, category, olderThanDays, show } = value as Record<string, unknown>
  if (typeof text !== 'string' || text.length > MAX_SEARCH_TEXT) return null
  if (!(MIN_BYTES_OPTIONS as readonly unknown[]).includes(minBytes)) return null
  if (category !== 'all' && !(FILE_CATEGORIES as readonly unknown[]).includes(category)) return null
  if (!(OLDER_THAN_OPTIONS as readonly unknown[]).includes(olderThanDays)) return null
  if (!(SHOW_OPTIONS as readonly unknown[]).includes(show)) return null
  return { text, minBytes, category, olderThanDays, show } as SearchCriteria
}
```

- [ ] **Step 4: Add `searchArgs`**

In `src/main/ipc/parse-args.ts`: add `import { parseSearchCriteria } from '@shared/search-criteria'`, add `type SearchCriteria` to the `@shared/tree-types` import, and after `topFilesArgs`:

```ts
/** `side:search`: `[scanId, nodeId, mode, criteria]`; the criteria are checked value by value. */
export function searchArgs(args: readonly unknown[]): [string, NodeId, SizeMode, SearchCriteria] {
  expectCount(args, 4)
  const criteria = parseSearchCriteria(args[3])
  if (criteria === null) throw new InvalidIpcArgumentsError('expected search criteria')
  return [scanIdArg(args[0]), nodeIdArg(args[1]), sizeModeArg(args[2]), criteria]
}
```

- [ ] **Step 5: Protocol, host, contract, handler, preload**

`src/shared/scanner-protocol.ts`: add `SearchCriteria`, `SearchResult` to the `./tree-types` import; add to the query union after the `'age'` member:

```ts
  /** Files and folders below a folder that match the criteria, biggest first (see `rankByOf`). */
  | { kind: 'search'; scanId: string; nodeId: NodeId; mode: SizeMode; criteria: SearchCriteria }
```

and to `ScannerQueryResults`: `search: SearchResult | null`.

`src/worker/scanner/scanner-host.ts`: add `import { parseSearchCriteria } from '@shared/search-criteria'`. In the parser `switch`, after `case 'age':`:

```ts
    case 'search': {
      const { mode } = value
      const criteria = parseSearchCriteria(value['criteria'])
      return str(nodeId) && SIZE_MODES.includes(mode as SizeMode) && criteria !== null
        ? { kind: 'search', scanId, nodeId, mode: mode as SizeMode, criteria }
        : null
    }
```

In the query executor `switch`, after `case 'age':`:

```ts
      case 'search':
        return sideViews.search(query.nodeId, query.mode, query.criteria)
```

`src/shared/ipc-contract.ts`: import `SearchCriteria`, `SearchResult` from tree-types; after `'side:age'` add

```ts
  'side:search': {
    args: [scanId: string, nodeId: NodeId, mode: SizeMode, criteria: SearchCriteria]
    result: SearchResult | null
  }
```

and in `StorageIqApi` after `getAgeBreakdown`:

```ts
  searchNodes(
    scanId: string,
    nodeId: NodeId,
    mode: SizeMode,
    criteria: SearchCriteria,
  ): Promise<SearchResult | null>
```

`src/main/ipc/tree-handlers.ts`: import `searchArgs` next to `topFilesArgs`; add `'side:search'` to the channel-name union next to `'side:top-files'` (line ~22); add after the `'side:age'` handler:

```ts
    'side:search': {
      parseArgs: searchArgs,
      handle: (_event, scanId, nodeId, mode, criteria) =>
        scanService.query({ kind: 'search', scanId, nodeId, mode, criteria }),
    },
```

`src/preload/index.ts`, after `getTopFiles`/the age entry:

```ts
  searchNodes: (scanId, nodeId, mode, criteria) =>
    invoke('side:search', scanId, nodeId, mode, criteria),
```

- [ ] **Step 6: Update the existing tests that list channels and the API**

- `src/main/ipc/register.test.ts`: add `searchArgs` to the `parse-args` import, add `'side:search': { parseArgs: searchArgs, handle: () => null },` after the `'side:top-files'` stub (line ~58), and `'side:search',` to the sorted channel list between `'side:age'` and `'side:top-files'` (line ~176).
- `src/preload/index.test.ts`, inside "the side-view calls send only ids and the Mode" (line ~140), add:
  ```ts
  const criteria = { text: 'a', minBytes: 0, category: 'all', olderThanDays: 0, show: 'all' }
  await call('searchNodes', 'scan-1', 'd1', 'size', criteria)
  expect(ipcRenderer.invoke).toHaveBeenCalledWith('side:search', 'scan-1', 'd1', 'size', criteria)
  ```
  and rename the test to "...send only ids, the Mode and the search criteria".
- `e2e/app.spec.ts` (list of exposed API names near line 45): add `'searchNodes'` (keep the list's existing order style; if it is alphabetical, insert alphabetically).
- `src/worker/scanner/scanner-host.test.ts`: find the existing `'top-files'` query test (`grep -n "top-files" src/worker/scanner/scanner-host.test.ts`) and add a sibling case that sends `{ kind: 'search', scanId, nodeId: 'd0', mode: 'size', criteria: { text: '', minBytes: 0, category: 'all', olderThanDays: 0, show: 'all' } }` and expects `{ rows: expect.any(Array), total: expect.any(Number) }`, plus a case with `criteria: { ...same, show: 'x' }` expecting the same rejection the file already expects for a malformed `top-files` query (copy its assertion).
- `src/renderer/src/test/fake-api.ts`: import `SearchResult`, `SearchRow`; export after `TEST_TOP_FILES`:

  ```ts
  export const TEST_SEARCH_ROWS: SearchRow[] = [
    {
      id: 'd4',
      name: 'Videos',
      folder: 'D:\\',
      size: 0.6 * GB,
      allocated: 0.6 * GB,
      modifiedMs: Date.UTC(2026, 10, 19, 12),
      isFolder: true,
    },
    {
      id: 'f1',
      name: 'movie.mp4',
      folder: 'D:\\Videos',
      size: 0.5 * GB,
      allocated: 0.5 * GB,
      modifiedMs: Date.UTC(2026, 10, 19, 12),
      isFolder: false,
    },
  ]
  ```

  and next to `getTopFiles` in the api object:

  ```ts
    searchNodes: vi.fn(
      async (): Promise<SearchResult | null> => ({
        rows: TEST_SEARCH_ROWS,
        total: TEST_SEARCH_ROWS.length,
      }),
    ),
  ```

- [ ] **Step 7: Run tests, typecheck, lint**

Run: `powershell.exe -NoProfile -Command "npx vitest run src/main src/preload src/worker/scanner/scanner-host.test.ts src/shared"` (expect PASS), `powershell.exe -NoProfile -Command "npm run typecheck"`, `powershell.exe -NoProfile -Command "npx eslint src e2e"`.

- [ ] **Step 8: Commit**

```bash
git add src/shared src/main src/preload src/worker src/renderer/src/test/fake-api.ts e2e/app.spec.ts
git commit -m "feat(ipc): side:search channel with validated criteria"
```

---

### Task 3: Store state and the SearchView component (integration, Sonnet)

**Files:**

- Create: `src/renderer/src/components/SearchView.tsx`, `src/renderer/src/components/SearchView.test.tsx`
- Modify: `src/renderer/src/stores/workspace-store.ts`

**Interfaces:**

- Consumes (Tasks 1 and 2): `SearchCriteria`, `SearchResult`, `SearchRow`, `EMPTY_SEARCH`, `hasSearchCriteria`, `MAX_SEARCH_TEXT`, `MIN_BYTES_OPTIONS`, `OLDER_THAN_OPTIONS`, `SHOW_OPTIONS`, `api.searchNodes`, `TEST_SEARCH_ROWS`, existing `topFilesCsv(rows)` (a `SearchRow` is a `TopFileRow`), `PaneShell`, `CopyCsvButton`, `ScanningNote`, `SideViewTable`, `SideViewError`, `PaneMessage`, `FileIcon`, selection helpers, `GONE_MESSAGE`.
- Produces (store `WorkspaceState`):
  `PaneTab = 'treemap' | 'top' | 'types' | 'age' | 'search'`
  `search: SearchCriteria` (reset to `EMPTY_SEARCH` by `startScan`), `searchFocusPending: boolean`
  `setSearch(patch: Partial<SearchCriteria>): void`, `openSearch(): void` (shows the pane on the Search tab and asks the text box to take focus), `consumeSearchFocus(): void`
  `fetchSearch(criteria: SearchCriteria): Promise<SearchResult | null>`
  `deleteIds(ids: NodeId[], permanent: boolean): Promise<void>` (the guts of `deleteSelection`, so Search can delete its own rows)
- Produces: `SearchView({ height }: { height: number })`, `SEARCH_DEBOUNCE_MS = 300`, `NO_CRITERIA_TEXT`, `NO_MATCHES_TEXT`, `searchStatusText(total, shown)`.

- [ ] **Step 1: Store changes**

In `src/renderer/src/stores/workspace-store.ts`:

1. Line ~62: `export type PaneTab = 'treemap' | 'top' | 'types' | 'age' | 'search'`.
2. Imports: `EMPTY_SEARCH` from `@shared/search-criteria`; `type SearchCriteria`, `type SearchResult` from `@shared/tree-types` (merge into the existing import).
3. `WorkspaceState` (near `paneTab`, line ~174 and the actions near `fetchTopFiles`, line ~232 and `deleteSelection`, line ~228):
   ```ts
   /** What the Search tab looks for; reset by a new scan. */
   search: SearchCriteria
   /** Set by `openSearch` (Ctrl+F); the Search view focuses its text box and clears it. */
   searchFocusPending: boolean
   ```
   ```ts
   setSearch(patch: Partial<SearchCriteria>): void
   openSearch(): void
   consumeSearchFocus(): void
   /** Files and folders below `treemapRootId` that match; null when that folder is gone. */
   fetchSearch(criteria: SearchCriteria): Promise<SearchResult | null>
   deleteIds(ids: NodeId[], permanent: boolean): Promise<void>
   ```
4. Initial state (next to `paneTab: 'treemap'`, line ~516): `search: EMPTY_SEARCH,` and `searchFocusPending: false,`. In `startScan`'s `set({...})` (the block with `selectedIds: new Set([ROOT_NODE_ID])`, line ~575) add `search: EMPTY_SEARCH,`.
5. Replace `deleteSelection` (line ~792 to its closing `},` at ~822) with these two actions (the body after the selection is computed is unchanged, just moved):
   ```ts
         async deleteSelection(permanent) {
           const { selectedId, selectedIds } = get()
           const selection =
             selectedIds.size > 0 ? [...selectedIds] : selectedId === null ? [] : [selectedId]
           await get().deleteIds(selection, permanent)
         },

         async deleteIds(selection, permanent) {
           const { scanId, phase } = get()
           // A request is still on its way (a held or repeated key): drop this one.
           if (scanId === null || phase === 'scanning' || deleteInFlight) return
           if (selection.length === 0) return
           // The root and "[N files]" rows are never deleted, not even alone (actionIds only drops
           // them from a multi-row selection).
           const deletable = selection.filter((id) => id !== ROOT_NODE_ID && !id.startsWith('g'))
           const { ids: sent, removed } =
             deletable.length === 0 ? { ids: [], removed: selection.length } : actionIds(selection)
           if (sent.length === 0) {
             set({
               announcement: `Skipped ${removed} ${removed === 1 ? 'row' : 'rows'} that cannot be acted on.`,
             })
             return
           }
           if (sent.length > MAX_ACTION_ITEMS) {
             set({ announcement: TOO_MANY_MESSAGE })
             return
           }
           deleteInFlight = true
           try {
             handleOutcome(await api.deleteNodes(scanId, sent, permanent), sent.length + removed)
           } catch (error) {
             fail(error)
           } finally {
             deleteInFlight = false
           }
         },
   ```
6. After `fetchTopFiles` (line ~852):
   ```ts
         async fetchSearch(criteria) {
           const { scanId, treemapRootId, mode } = get()
           if (scanId === null || treemapRootId === null) return null
           return await api.searchNodes(scanId, treemapRootId, mode, criteria)
         },
   ```
7. After `togglePane` (line ~941):
   ```ts
         setSearch(patch) {
           set({ search: { ...get().search, ...patch } })
         },

         openSearch() {
           set({ paneTab: 'search', treemapVisible: true, searchFocusPending: true })
         },

         consumeSearchFocus() {
           set({ searchFocusPending: false })
         },
   ```

Run the existing store tests now to prove the `deleteIds` split changed nothing: `powershell.exe -NoProfile -Command "npx vitest run src/renderer/src/stores"` (expect PASS). The `deleteSelection` tests in `TreeGrid.test.tsx` and `Ribbon.test.tsx` must still pass too.

- [ ] **Step 2: Write the failing component tests**

Create `src/renderer/src/components/SearchView.test.tsx`:

```tsx
// @vitest-environment jsdom
import { act, fireEvent, screen, waitFor } from '@testing-library/react'
import { describe, expect, it, vi } from 'vitest'
import { EMPTY_SEARCH } from '@shared/search-criteria'
import type { SearchResult } from '@shared/tree-types'
import { GONE_MESSAGE } from '../stores/workspace-store'
import { createFakeApi, TEST_SEARCH_ROWS } from '../test/fake-api'
import { renderWithStores } from '../test/render'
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
    expect(screen.getByRole('row', { name: /Videos/ })).toBeInTheDocument()
    expect(screen.getByRole('status')).toHaveTextContent('2 matches')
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
    api.searchNodes.mockResolvedValue(result(['a.bin'], 12345))
    await renderView(api)
    type('a')
    await screen.findByRole('row', { name: /a\.bin/ })
    expect(screen.getByRole('status')).toHaveTextContent('Showing 1 of 12,345 matches')
  })

  it('says so when nothing matches', async () => {
    const api = createFakeApi()
    api.searchNodes.mockResolvedValue({ rows: [], total: 0 })
    await renderView(api)
    type('zzz')
    expect(await screen.findByText(NO_MATCHES_TEXT)).toBeInTheDocument()
  })

  it('drops an answer that arrives after newer criteria', async () => {
    const api = createFakeApi()
    const resolvers: Array<(value: SearchResult) => void> = []
    api.searchNodes.mockImplementation(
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
    api.searchNodes.mockResolvedValueOnce(null)
    await renderView(api)
    type('a')
    expect(await screen.findByText(GONE_MESSAGE)).toBeInTheDocument()

    api.searchNodes.mockRejectedValueOnce(new Error('worker died'))
    type('ab')
    expect(await screen.findByText(LOAD_ERROR_TEXT)).toBeInTheDocument()
    expect(screen.queryByText(GONE_MESSAGE)).toBeNull()
    fireEvent.click(screen.getByRole('button', { name: 'Try again' }))
    await screen.findByRole('row', { name: /movie\.mp4/ })
  })

  it('Delete sends the selected rows to the Recycle Bin and Shift+Delete deletes for good', async () => {
    const { api } = await renderView()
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
    expect(api.showContextMenu.mock.calls[0]![1]).toEqual(['f1'])
  })

  it('the criteria reset with a new scan', async () => {
    const { workspace } = await renderView()
    act(() => workspace.getState().setSearch({ text: 'abc', show: 'files' }))
    await act(() => workspace.getState().startScan('D:\\'))
    expect(workspace.getState().search).toEqual(EMPTY_SEARCH)
  })

  it('openSearch (Ctrl+F) focuses the text box, but opening the tab by click does not', async () => {
    const { workspace } = await renderView()
    expect(box()).not.toHaveFocus()
    act(() => workspace.getState().openSearch())
    await waitFor(() => expect(box()).toHaveFocus())
    expect(workspace.getState().searchFocusPending).toBe(false)
  })
})

vi.mock('../lib/use-pane-folder', () => ({ usePaneFolderName: () => 'D:\\' }))
```

Before running: check `createFakeApi` for the exact names of the context-menu and delete mocks (`grep -n "showContextMenu\|deleteNodes" src/renderer/src/test/fake-api.ts`) and fix the two assertions that use `api.showContextMenu` / `api.deleteNodes` to those names and the real argument order of the store's `showContextMenu` call (see `onRowContextMenu` in `TopFilesView.tsx`: ids first). Remove the final `vi.mock` line if `PaneShell` already renders under `renderWithStores` in `TopFilesView.test.tsx` without it (it does not mock it there); it is only a fallback.

If `deleteNodes` is not called because the fake scan leaves `phase === 'scanning'`, look at how `TreeGrid.test.tsx` drives its Delete test (`grep -n "Delete" src/renderer/src/components/TreeGrid.test.tsx`) and use the same setup.

- [ ] **Step 3: Run to verify it fails**

Run: `powershell.exe -NoProfile -Command "npx vitest run src/renderer/src/components/SearchView.test.tsx"`
Expected: FAIL (`./SearchView` missing).

- [ ] **Step 4: Implement `SearchView.tsx`**

Create `src/renderer/src/components/SearchView.tsx`:

```tsx
import { type KeyboardEvent, type MouseEvent, useEffect, useMemo, useRef, useState } from 'react'
import { CATEGORY_LABELS } from '@shared/file-category'
import {
  hasSearchCriteria,
  MAX_SEARCH_TEXT,
  MIN_BYTES_OPTIONS,
  OLDER_THAN_OPTIONS,
  SHOW_OPTIONS,
} from '@shared/search-criteria'
import {
  FILE_CATEGORIES,
  type NodeId,
  type SearchCriteria,
  type SearchResult,
} from '@shared/tree-types'
import { topFilesCsv } from '../lib/csv'
import { formatCount, formatDate, formatSize, middleTruncate } from '../lib/format'
import { extendBy, rangeTo, selectAll, type Selection, single, toggle } from '../lib/selection'
import { GONE_MESSAGE } from '../stores/workspace-store'
import { useWorkspace } from '../stores/workspace-store-context'
import { CopyCsvButton } from './CopyCsvButton'
import { FileIcon } from './FileIcon'
import { PaneShell } from './PaneShell'
import { PaneMessage, ScanningNote, SideViewError, SideViewTable } from './SideViewParts'

/** Quiet time after the last edit before the search runs. */
export const SEARCH_DEBOUNCE_MS = 300
export const NO_CRITERIA_TEXT = 'Type a name or choose a filter to search this folder.'
export const NO_MATCHES_TEXT = 'Nothing matches.'
const FOLDER_CHARS = 48
const NO_SELECTION: Selection = { ids: new Set(), activeId: null, anchorId: null }

const MIN_BYTES_LABELS: Record<number, string> = {
  0: 'Any',
  1048576: '1 MB',
  10485760: '10 MB',
  104857600: '100 MB',
  1073741824: '1 GB',
}
const OLDER_LABELS: Record<number, string> = {
  0: 'Any',
  30: 'Older than 30 days',
  91: 'Older than 3 months',
  182: 'Older than 6 months',
  365: 'Older than 1 year',
  730: 'Older than 2 years',
  1826: 'Older than 5 years',
}
const SHOW_LABELS = { all: 'Files and folders', files: 'Files only', folders: 'Folders only' }

export function searchRowDomId(id: NodeId): string {
  return `search-row-${id}`
}

/** "1,234 matches" or, when the list is capped, "Showing 1,000 of 12,345 matches". */
export function searchStatusText(total: number, shown: number): string {
  if (total > shown) return `Showing ${formatCount(shown)} of ${formatCount(total)} matches`
  return `${formatCount(total)} ${total === 1 ? 'match' : 'matches'}`
}

function Field({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <label className="flex items-center gap-1 text-xs text-ink-muted">
      {label}
      {children}
    </label>
  )
}

const CONTROL_CLASS =
  'h-6 rounded-control border border-line bg-surface px-1.5 text-[13px] leading-[18px] text-ink'

type Status = 'idle' | 'ready' | 'gone' | 'error'

/**
 * Files and folders below the treemap folder that match a name and filters (spec: Phase 6).
 * The criteria live in the workspace store and reset with a new scan. Editing searches again after
 * `SEARCH_DEBOUNCE_MS` of quiet, and an answer that is no longer the newest is dropped. The rows
 * are the scanner's top 1,000; selection, Delete and the Explorer menu work as in the folder tree.
 */
export function SearchView({ height }: { height: number }) {
  const scanId = useWorkspace((s) => s.scanId)
  const treemapRootId = useWorkspace((s) => s.treemapRootId)
  const revision = useWorkspace((s) => s.revision)
  const mode = useWorkspace((s) => s.mode)
  const unit = useWorkspace((s) => s.unit)
  const criteria = useWorkspace((s) => s.search)
  const focusPending = useWorkspace((s) => s.searchFocusPending)
  const setSearch = useWorkspace((s) => s.setSearch)
  const consumeSearchFocus = useWorkspace((s) => s.consumeSearchFocus)
  const fetchSearch = useWorkspace((s) => s.fetchSearch)
  const deleteIds = useWorkspace((s) => s.deleteIds)
  const reveal = useWorkspace((s) => s.reveal)
  const announce = useWorkspace((s) => s.announce)
  const openInExplorer = useWorkspace((s) => s.openInExplorer)
  const showContextMenu = useWorkspace((s) => s.showContextMenu)
  const copyPaths = useWorkspace((s) => s.copyPaths)

  const [status, setStatus] = useState<Status>('idle')
  const [result, setResult] = useState<SearchResult | null>(null)
  const [attempt, setAttempt] = useState(0)
  const [selection, setSelection] = useState<Selection>(NO_SELECTION)
  const inputRef = useRef<HTMLInputElement>(null)
  const issued = useRef(criteria)

  const rows = useMemo(() => result?.rows ?? [], [result])
  const ids = useMemo(() => rows.map((row) => row.id), [rows])

  useEffect(() => {
    if (!focusPending) return
    inputRef.current?.focus()
    consumeSearchFocus()
  }, [focusPending, consumeSearchFocus])

  useEffect(() => {
    if (scanId === null || treemapRootId === null || !hasSearchCriteria(criteria)) {
      setStatus('idle')
      setResult(null)
      return
    }
    let current = true
    // New criteria wait for a quiet moment; a new tree revision or a retry runs at once.
    const delay = criteria === issued.current ? 0 : SEARCH_DEBOUNCE_MS
    issued.current = criteria
    const timer = setTimeout(() => {
      fetchSearch(criteria).then(
        (next) => {
          if (!current) return
          if (next === null) setStatus('gone')
          else {
            setResult(next)
            setStatus('ready')
          }
        },
        () => {
          if (current) setStatus('error')
        },
      )
    }, delay)
    return () => {
      current = false
      clearTimeout(timer)
    }
  }, [scanId, treemapRootId, revision, mode, criteria, fetchSearch, attempt])

  // The rows belong to one folder of one scan: a selection never outlives them.
  useEffect(() => {
    setSelection(NO_SELECTION)
  }, [scanId, treemapRootId])

  useEffect(() => {
    if (selection.activeId === null) return
    document.getElementById(searchRowDomId(selection.activeId))?.scrollIntoView?.({
      block: 'nearest',
    })
  }, [selection.activeId])

  const activeIndex = selection.activeId === null ? -1 : ids.indexOf(selection.activeId)
  const actionIds = (): NodeId[] => {
    const selected = ids.filter((id) => selection.ids.has(id))
    if (selected.length > 0) return selected
    return selection.activeId === null ? [] : [selection.activeId]
  }
  const edit = (patch: Partial<SearchCriteria>) => setSearch(patch)

  const moveTo = (index: number, event: KeyboardEvent) => {
    const id = ids[Math.max(0, Math.min(ids.length - 1, index))]
    if (id === undefined) return
    if (event.shiftKey) setSelection(rangeTo(selection, ids, id, event.ctrlKey))
    else if (event.ctrlKey) setSelection({ ...selection, activeId: id })
    else setSelection(single(id))
  }

  const openMenuForActive = () => {
    if (selection.activeId === null) return
    const rect = document
      .getElementById(searchRowDomId(selection.activeId))
      ?.getBoundingClientRect()
    void showContextMenu(actionIds(), (rect?.left ?? 0) + 32, rect?.bottom ?? 0, false)
  }

  const onKeyDown = (event: KeyboardEvent<HTMLDivElement>) => {
    if (ids.length === 0) return
    const key = event.key
    const several = selection.ids.size > 1
    let handled = true
    if (key === 'ArrowDown' || key === 'ArrowUp') {
      const delta = key === 'ArrowDown' ? 1 : -1
      if (event.shiftKey && !event.ctrlKey) setSelection(extendBy(selection, ids, delta))
      else moveTo(activeIndex === -1 ? 0 : activeIndex + delta, event)
    } else if (key === 'Home') moveTo(0, event)
    else if (key === 'End') moveTo(ids.length - 1, event)
    else if (key === ' ' && selection.activeId !== null) {
      setSelection(toggle(selection, selection.activeId))
    } else if (event.ctrlKey && key.toLowerCase() === 'a') {
      setSelection(selectAll(ids, selection))
    } else if (key === 'Escape') {
      if (several && selection.activeId !== null) setSelection(single(selection.activeId))
      else handled = false
    } else if (key === 'Enter' && selection.activeId !== null) {
      if (several) announce('Select a single item first.')
      else void openInExplorer(selection.activeId)
    } else if ((key === 'F10' && event.shiftKey) || key === 'ContextMenu') {
      openMenuForActive()
    } else if (event.ctrlKey && key.toLowerCase() === 'c' && selection.activeId !== null) {
      void copyPaths(actionIds())
    } else if (key === 'Delete') {
      // Delete: Recycle Bin; Shift+Delete: permanent. Any other modifier leaves the key alone.
      if (event.ctrlKey || event.altKey || event.metaKey) handled = false
      else if (!event.repeat) void deleteIds(actionIds(), event.shiftKey)
    } else handled = false
    if (handled) event.preventDefault()
  }

  const onRowClick = (id: NodeId, event: MouseEvent) => {
    const additive = event.ctrlKey || event.metaKey
    if (event.shiftKey) setSelection(rangeTo(selection, ids, id, additive))
    else if (additive) setSelection(toggle(selection, id))
    else setSelection(single(id))
  }

  const onRowContextMenu = (id: NodeId, event: MouseEvent) => {
    event.preventDefault()
    let sent: NodeId[]
    if (selection.ids.has(id)) {
      setSelection({ ...selection, activeId: id })
      sent = ids.filter((candidate) => selection.ids.has(candidate))
    } else {
      setSelection(single(id))
      sent = [id]
    }
    void showContextMenu(sent, event.clientX, event.clientY, event.shiftKey)
  }

  const sizeLabel = mode === 'allocated' ? 'Allocated' : 'Size'

  let body
  if (status === 'idle') body = <PaneMessage>{NO_CRITERIA_TEXT}</PaneMessage>
  else if (status === 'gone') body = <PaneMessage>{GONE_MESSAGE}</PaneMessage>
  else if (status === 'error') body = <SideViewError onRetry={() => setAttempt((n) => n + 1)} />
  else if (rows.length === 0) body = <PaneMessage>{NO_MATCHES_TEXT}</PaneMessage>
  else {
    body = (
      <div className="flex min-h-0 flex-1 flex-col" onKeyDown={onKeyDown}>
        <SideViewTable
          label="Search results"
          columns={[
            { label: 'Name' },
            { label: 'Folder' },
            { label: sizeLabel, numeric: true },
            { label: 'Modified' },
          ]}
        >
          {rows.map((row) => {
            const selected = selection.ids.has(row.id)
            const bytes = mode === 'allocated' ? row.allocated : row.size
            return (
              <tr
                key={row.id}
                id={searchRowDomId(row.id)}
                aria-selected={selected}
                data-active={row.id === selection.activeId ? 'true' : undefined}
                onClick={(event) => onRowClick(row.id, event)}
                onDoubleClick={(event) => {
                  if (!event.shiftKey && !event.ctrlKey && !event.metaKey) void reveal(row.id)
                }}
                onContextMenu={(event) => onRowContextMenu(row.id, event)}
                className={`h-[30px] cursor-default select-none ${
                  selected
                    ? 'bg-selection shadow-[inset_2px_0_0_var(--accent)]'
                    : 'hover:bg-row-hover'
                }`}
              >
                <td className="max-w-0 px-3">
                  <span className="flex min-w-0 items-center gap-2">
                    <FileIcon
                      row={{ id: row.id, kind: row.isFolder ? 'folder' : 'file', name: row.name }}
                      root={false}
                    />
                    <span className="min-w-0 truncate" title={row.name}>
                      {row.name}
                    </span>
                  </span>
                </td>
                <td className="truncate px-3 text-ink-muted" title={row.folder}>
                  {middleTruncate(row.folder, FOLDER_CHARS)}
                </td>
                <td
                  className="px-3 text-right"
                  data-bytes={bytes}
                  title={`${formatCount(bytes)} bytes`}
                >
                  {formatSize(bytes, unit)}
                </td>
                <td className="truncate px-3">{formatDate(row.modifiedMs)}</td>
              </tr>
            )
          })}
        </SideViewTable>
      </div>
    )
  }

  return (
    <PaneShell
      height={height}
      label="Search"
      actions={
        <>
          <input
            ref={inputRef}
            type="text"
            aria-label="Search by name"
            placeholder="Search by name (Ctrl+F)"
            maxLength={MAX_SEARCH_TEXT}
            value={criteria.text}
            onChange={(event) => edit({ text: event.target.value })}
            className={`${CONTROL_CLASS} w-48`}
          />
          <Field label="Min size">
            <select
              aria-label="Min size"
              value={criteria.minBytes}
              onChange={(event) =>
                edit({ minBytes: Number(event.target.value) as SearchCriteria['minBytes'] })
              }
              className={CONTROL_CLASS}
            >
              {MIN_BYTES_OPTIONS.map((bytes) => (
                <option key={bytes} value={bytes}>
                  {MIN_BYTES_LABELS[bytes]}
                </option>
              ))}
            </select>
          </Field>
          <Field label="Type">
            <select
              aria-label="Type"
              value={criteria.category}
              onChange={(event) =>
                edit({ category: event.target.value as SearchCriteria['category'] })
              }
              className={CONTROL_CLASS}
            >
              <option value="all">All</option>
              {FILE_CATEGORIES.map((category) => (
                <option key={category} value={category}>
                  {CATEGORY_LABELS[category]}
                </option>
              ))}
            </select>
          </Field>
          <Field label="Age">
            <select
              aria-label="Age"
              value={criteria.olderThanDays}
              onChange={(event) =>
                edit({
                  olderThanDays: Number(event.target.value) as SearchCriteria['olderThanDays'],
                })
              }
              className={CONTROL_CLASS}
            >
              {OLDER_THAN_OPTIONS.map((days) => (
                <option key={days} value={days}>
                  {OLDER_LABELS[days]}
                </option>
              ))}
            </select>
          </Field>
          <Field label="Show">
            <select
              aria-label="Show"
              value={criteria.show}
              onChange={(event) => edit({ show: event.target.value as SearchCriteria['show'] })}
              className={CONTROL_CLASS}
            >
              {SHOW_OPTIONS.map((show) => (
                <option key={show} value={show}>
                  {SHOW_LABELS[show]}
                </option>
              ))}
            </select>
          </Field>
          <CopyCsvButton build={() => topFilesCsv(rows)} rows={rows.length} />
        </>
      }
    >
      <ScanningNote />
      {status === 'ready' && result !== null && (
        <p role="status" className="shrink-0 px-3 pb-1 text-xs leading-4 text-ink-muted">
          {searchStatusText(result.total, rows.length)}
        </p>
      )}
      {body}
    </PaneShell>
  )
}
```

Implementation notes for the implementer:

- `PaneShell`'s `actions` slot sits in the header. If the header does not wrap and the five controls overflow, add `flex-wrap`/`min-w-0` to the header container in `PaneShell.tsx` (only if needed; check with the e2e screenshot or by running the app).
- Copy the exact `React.ReactNode` import style used elsewhere (`import type { ReactNode } from 'react'`) instead of the `React.` namespace if lint complains.
- `Select the single item` text: use `SINGLE_ITEM_MESSAGE` exported by `./TreeGrid` instead of the literal `'Select a single item first.'` (as `TopFilesView` does), and import it.
- Token class names (`bg-surface`, `border-line`, `text-ink`, `rounded-control`) must exist in this repo's Tailwind tokens; the ones used by `TopFilesView`/`SideViewParts` are `bg-panel`, `border-line`, `text-ink`, `text-ink-muted`, `rounded-control`. If `bg-surface` does not exist, use `bg-panel`.

- [ ] **Step 5: Run the component tests, then the store and view suites**

Run: `powershell.exe -NoProfile -Command "npx vitest run src/renderer/src/components/SearchView.test.tsx"` then `powershell.exe -NoProfile -Command "npx vitest run src/renderer"`
Expected: PASS.

- [ ] **Step 6: Typecheck, lint, commit**

Run: `powershell.exe -NoProfile -Command "npm run typecheck:web"` and `powershell.exe -NoProfile -Command "npx eslint src/renderer"`.

```bash
git add src/renderer
git commit -m "feat(renderer): Search view with debounce, stale-answer guard and delete"
```

---

### Task 4: Tab, pane and Ctrl+F wiring (integration, Sonnet)

**Files:**

- Create: `src/renderer/src/lib/use-search-shortcut.ts`, `src/renderer/src/lib/use-search-shortcut.test.tsx`
- Modify: `src/renderer/src/components/SideViewTabs.tsx`, `src/renderer/src/components/PaneView.tsx`, `src/renderer/src/App.tsx`
- Test: `src/renderer/src/components/SideViewTabs.test.tsx` (and any other test that lists the tabs)

**Interfaces:**

- Consumes (Task 3): `PaneTab` with `'search'`, `openSearch()`, `SearchView`.
- Produces: `useSearchShortcut(): void`; `PANE_TABS` has a fifth entry `{ id: 'search', label: 'Search' }`.

- [ ] **Step 1: Write the failing tests**

Create `src/renderer/src/lib/use-search-shortcut.test.tsx`:

```tsx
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
```

In `src/renderer/src/components/SideViewTabs.test.tsx` change the expected list (line ~12 and ~15) to five tabs: `['Treemap', 'Top files', 'Types', 'Age', 'Search']`, rename the test to "offers Treemap, Top files, Types, Age and Search as tabs of one tab list", and extend the `aria-selected` array on the next lines with one more `'false'`. Run `grep -rn "'Age'\]" src/renderer` for other places that list the tabs and update them the same way.

- [ ] **Step 2: Run to verify it fails**

Run: `powershell.exe -NoProfile -Command "npx vitest run src/renderer/src/lib/use-search-shortcut.test.tsx src/renderer/src/components/SideViewTabs.test.tsx"`
Expected: FAIL.

- [ ] **Step 3: Implement**

Create `src/renderer/src/lib/use-search-shortcut.ts`:

```ts
import { useEffect } from 'react'
import { useWorkspace } from '../stores/workspace-store-context'

/** Ctrl+F opens the Search tab and focuses its text box (once a scan exists). */
export function useSearchShortcut(): void {
  const hasScan = useWorkspace((s) => s.scanId !== null)
  const openSearch = useWorkspace((s) => s.openSearch)
  useEffect(() => {
    if (!hasScan) return
    const onKeyDown = (event: KeyboardEvent) => {
      if (!event.ctrlKey || event.altKey || event.shiftKey || event.metaKey) return
      if (event.key.toLowerCase() !== 'f') return
      // An open dialog or menu keeps the key.
      if (document.querySelector('dialog[open], [role="menu"]') !== null) return
      event.preventDefault()
      openSearch()
    }
    window.addEventListener('keydown', onKeyDown)
    return () => window.removeEventListener('keydown', onKeyDown)
  }, [hasScan, openSearch])
}
```

`SideViewTabs.tsx`: append `{ id: 'search', label: 'Search' },` to `PANE_TABS` and change the doc comment text "arrow keys move between the tabs" unchanged.

`PaneView.tsx`: `import { SearchView } from './SearchView'` and add before `case 'treemap':`

```tsx
    case 'search':
      return <SearchView height={height} />
```

`App.tsx`: `import { useSearchShortcut } from './lib/use-search-shortcut'` and call `useSearchShortcut()` next to the other hooks at the top of the `App` component (just before the `useEffect` that loads app info, line ~46).

- [ ] **Step 4: Run the renderer suite, typecheck, lint**

Run: `powershell.exe -NoProfile -Command "npx vitest run src/renderer"` (expect PASS; fix any other test that enumerates the tabs), `powershell.exe -NoProfile -Command "npm run typecheck:web"`, `powershell.exe -NoProfile -Command "npx eslint src/renderer"`.

- [ ] **Step 5: Commit**

```bash
git add src/renderer
git commit -m "feat(renderer): Search tab and Ctrl+F"
```

---

### Task 5: End-to-end (integration, Sonnet)

**Files:**

- Modify: `e2e/side-views.spec.ts`

**Interfaces:**

- Consumes: the fixture of `createScanFixture` (`folder-01`..`folder-12`, each with `nested/`, files `file-<n>.<ext>`, `root-file.txt` of 777 bytes), `scanFixture()`, `tab()` helpers already in the spec, and main's recorded delete requests (`__storageiqDeleteRequests`, as in `e2e/workspace.spec.ts`; nothing is really deleted).

- [ ] **Step 1: Update the tab-count test**

In `e2e/side-views.spec.ts`, change the first test's title to "the bottom pane has five tabs, and the View tab follows them" and the expected `toHaveText([...])` list to end with `'Age', 'Search'`.

- [ ] **Step 2: Add the search tests**

Add `import path from 'node:path'` at the top, and append:

```ts
const deleteRequests = () =>
  app!.evaluate(() =>
    (
      globalThis as unknown as {
        __storageiqDeleteRequests: () => Array<{ paths: string[]; permanent: boolean }>
      }
    ).__storageiqDeleteRequests(),
  )

test('Ctrl+F opens Search with the text box focused', async () => {
  await scanFixture()
  await expect(tab('Treemap')).toHaveAttribute('aria-selected', 'true')
  await page.keyboard.press('Control+f')
  await expect(tab('Search')).toHaveAttribute('aria-selected', 'true')
  await expect(page.getByRole('textbox', { name: 'Search by name' })).toBeFocused()
  await expect(
    page.getByText('Type a name or choose a filter to search this folder.'),
  ).toBeVisible()
})

test('Search finds files and folders and deletes a result from the Search tab', async () => {
  const { fixture: f } = await scanFixture()
  await tab('Search').click()
  const region = page.getByRole('region', { name: 'Search' })
  const box = region.getByRole('textbox', { name: 'Search by name' })

  // A file by name: the root file, 777 bytes.
  await box.fill('root-file')
  await expect(region.getByRole('status')).toHaveText('1 match')
  await expect(region.getByRole('row', { name: /root-file\.txt/ })).toHaveCount(1)

  // A folder by name, folders only.
  await box.fill('folder-12')
  await region.getByRole('combobox', { name: 'Show' }).selectOption('folders')
  const row = region.getByRole('row', { name: /folder-12/ })
  await expect(row).toHaveCount(1)
  await expect(region.getByRole('status')).toHaveText('1 match')

  // A wildcard over the whole name, files only: every folder-12 file is below it.
  await region.getByRole('combobox', { name: 'Show' }).selectOption('files')
  await box.fill('file-?.*')
  await expect(region.getByRole('status')).toContainText('matches')

  // Delete a result: the request names the folder's real path; nothing is deleted.
  await box.fill('folder-12')
  await region.getByRole('combobox', { name: 'Show' }).selectOption('folders')
  await row.click()
  await page.keyboard.press('Delete')
  await expect.poll(async () => (await deleteRequests()).length).toBe(1)
  expect((await deleteRequests())[0]).toEqual({
    paths: [path.join(f.root, 'folder-12')],
    permanent: false,
  })
})
```

- [ ] **Step 3: Run the e2e file**

Run in Git Bash: `unset ELECTRON_RUN_AS_NODE && npx electron-vite build && npx playwright test e2e/side-views.spec.ts`
Expected: PASS. If the Delete press does nothing, make sure the row click focused the table (the scroll container is `tabIndex=0`); if Playwright's click lands outside it, `await region.getByRole('table', { name: 'Search results' }).focus()` first (the table's parent is the focusable element). If `__storageiqDeleteRequests` is missing, copy the setup `e2e/workspace.spec.ts` uses for its delete test (same launch helper).

Also run the app-level specs that list the API or tabs: `unset ELECTRON_RUN_AS_NODE && npx playwright test e2e/app.spec.ts e2e/workspace.spec.ts`.

- [ ] **Step 4: Commit**

```bash
git add e2e/side-views.spec.ts
git commit -m "test(e2e): search a fixture and delete a result"
```

---

### Task 6: Docs (complete code, Haiku)

**Files:**

- Modify: `CHANGELOG.md`, `docs/ROADMAP.md`, `README.md`

- [ ] **Step 1: CHANGELOG**

In `CHANGELOG.md`, insert above `## [0.4.0-beta.1] - 2026-11-28`:

```md
## [Unreleased]

### Added

- A Search tab in the bottom pane finds files and folders below the folder you are looking at. Type part of a name (case does not matter; `*` and `?` work as wildcards) and narrow the list by minimum size, file type, age or files and folders. Results are listed biggest first, up to 1,000, with the number of matches above them. Right-click, Delete, Shift+Delete and Copy as CSV work on the results as they do in Top files. Ctrl+F opens the tab and puts the cursor in the search box.
```

- [ ] **Step 2: ROADMAP**

In `docs/ROADMAP.md`: set `**Current phase:** Phase 6 — Search` and `**Last updated:** 2026-11-29`. Insert after the Phase 5 "Decisions: ... Not in this phase: ..." line and before `### Release checklist`:

```md
### Phase 6 — Search (task checklist)

Spec: [Phase 6 — Search design](superpowers/specs/2026-11-29-phase-6-search-design.md). Plan: [Phase 6 plan](superpowers/plans/2026-11-29-phase-6-search.md).

- [ ] T1 Scanner search (name, size, type, age, files/folders) on a shared top-N heap; 2M-file perf case (limit 500 ms)
- [ ] T2 Query `search`, channel `side:search` with validated criteria, preload `searchNodes`
- [ ] T3 Workspace store (`search` criteria, `deleteIds`) and the Search view
- [ ] T4 Search tab and Ctrl+F
- [ ] T5 E2E (search a fixture, delete a result)
- [ ] T6 Docs

Not in this phase: regular expressions, matching on the full path, search history, filtering the tree in place, a separate export of search results. The next release after this phase is 1.0.0.
```

- [ ] **Step 3: README**

In `README.md` line 5, replace the sentence `Next: side views (top files, file types, file age).` with `Side views list the biggest files, the space by file type and by file age, and a Search tab finds files and folders by name, size, type and age.`

- [ ] **Step 4: Format check and commit**

Run: `powershell.exe -NoProfile -Command "npx prettier --check CHANGELOG.md docs/ROADMAP.md README.md"` (fix with `--write` if needed).

```bash
git add CHANGELOG.md docs/ROADMAP.md README.md
git commit -m "docs: Phase 6 search checklist, changelog and README"
```

After the last task, run the full gate once: `powershell.exe -NoProfile -Command "npm run typecheck; npm run lint; npm test"`, then `powershell.exe -NoProfile -Command "npm run test:perf"`, then the full e2e run (`unset ELECTRON_RUN_AS_NODE && npm run test:e2e`), and tick the ROADMAP boxes.

---

## Self-Review

**Spec coverage.** §1 scope (search only; out-of-scope list repeated in constraints and ROADMAP): T1 to T6. §2: Search tab after Age (T4), header text box + four selects with the exact options and labels (T3: `MIN_BYTES_LABELS`, `CATEGORY_LABELS`, `OLDER_LABELS`, `SHOW_LABELS`), matching rules (T1 `searchNodes`/`globMatch`), empty box with a filter still searches and empty-with-no-filter shows a hint (T3 `hasSearchCriteria`, `NO_CRITERIA_TEXT`), 300 ms debounce and Ctrl+F (T3, T4), Type filter files only and folder Age via rolled-up modified time (T1), sort/ties/1,000 cap/status line (T1, T3 `searchStatusText`), table columns and Explorer menu, Delete, Copy CSV, scanning note (T3), criteria reset with a new scan (T3 `startScan`). §3: shared heap, `searchNodes`, `SideViews.search` with the cache keyed by criteria (T1); types (T1); protocol, `side:search`, preload, validation in main (T2); `SearchView` from `SideViewParts` and `PANE_TABS` entry (T3, T4). §4 errors: gone message, `SideViewError` with Try again, latest request wins (T3, tested). §5 tests: unit (T1), perf at 2M files under 500 ms (T1), IPC validation (T2), component incl. debounce, hint, status line, Ctrl+F, stale (T3, T4), e2e search then delete (T5).

**Placeholder scan.** No TBD or "similar to". Steps that depend on a name in code I did not open (`createFakeApi` mock names for context menu and delete, the e2e `__storageiqDeleteRequests` helper, scanner-host test shape, Tailwind token names) say exactly what to grep and what to do with the result.

**Type consistency.** `SearchCriteria`, `SearchRow`, `SearchResult` (T1) are used unchanged in T2 to T5. `searchNodes(store, folder, criteria, rankBy, limit, nowMs)` is called with six arguments in T1 tests, perf and `SideViews.search`. Query field names `{ kind: 'search', scanId, nodeId, mode, criteria }` are the same in protocol, host parser, handler and executor. Store names `search`, `searchFocusPending`, `setSearch`, `openSearch`, `consumeSearchFocus`, `fetchSearch`, `deleteIds` match between T3, T4 and the tests. API name `searchNodes` matches contract, preload, fake API, preload test and `e2e/app.spec.ts`.
