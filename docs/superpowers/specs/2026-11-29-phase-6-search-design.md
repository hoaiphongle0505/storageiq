# Phase 6: Search

**Status:** approved by the product owner on 2026-11-29
**Completes:** the MVP. The next release after this phase is 1.0.0.

## 1. Scope

Phase 6 is "delete to the Recycle Bin with confirmation, and search". Delete (keyboard, ribbon and the Explorer menu) shipped in 0.2.0-beta.2, and New folder shipped in Phase 3. This phase adds **search** only.

Out of scope: regular expressions, matching on the full path, search history, filtering the tree in place, and a separate export of search results.

## 2. Behaviour

- A **Search** tab is added to the bottom pane, after Age. Like Top files, Types and Age, it covers the scanned data below the folder the pane shows.
- The tab header holds a text box and four selects:
  - **Min size:** Any, 1 MB, 10 MB, 100 MB, 1 GB (1 MB = 1,048,576 bytes; measured in the current size mode: allocated size in Allocated mode, logical size otherwise).
  - **Type:** All, or one of the `FILE_CATEGORIES` with the treemap's labels.
  - **Age:** Any, or older than 30 days, 3 months, 6 months, 1 year, 2 years, 5 years. These are the edges the Age view already uses (`AGE_EDGES_DAYS`).
  - **Show:** Files and folders, Files only, Folders only.
- Name matching ignores case. Without `*` or `?` the text matches anywhere in the name. With either, it is a wildcard over the whole name (`*` any run, `?` one character); every other character is literal.
- An empty text box with at least one filter set still searches. An empty box with no filter shows a hint and runs nothing.
- Typing and changing a select search again after 300 ms of quiet. **Ctrl+F** opens the Search tab and focuses the text box.
- A Type filter other than All matches files only. An Age filter on a folder uses the folder's rolled-up modified time (the Last Modified column).
- Results are sorted biggest first (by the same size the Min size filter uses), ties by scan order, and capped at 1,000 rows (`TOP_FILES_LIMIT`). A status line reads "1,234 matches" or "Showing 1,000 of 12,345 matches".
- The table matches Top files: icon and name, folder, size, modified. Right-click opens the Explorer menu; Delete and Shift+Delete, Copy CSV and the existing scanning note behave as in Top files.
- The criteria live in the pane's state and reset with a new scan.

## 3. Architecture

**Scanner worker** ([side-views.ts](../../../src/worker/scanner/side-views.ts)):

- The min-heap in `topFiles` moves into one shared top-N helper. `topFiles` and search both use it, and `topFiles` returns exactly what it returns today.
- `searchNodes(store, folder, criteria, rankBy, limit)` visits every folder and file below `folder` (not `folder` itself), keeps those that pass every filter, counts them all and returns the top `limit` with the total.
- `SideViews.search(nodeId, mode, criteria)` goes through the existing per-version cache, keyed by the criteria.

**Shared types** ([tree-types.ts](../../../src/shared/tree-types.ts)):

```ts
interface SearchCriteria {
  text: string // at most 260 characters
  minBytes: 0 | 1048576 | 10485760 | 104857600 | 1073741824
  category: FileCategory | 'all'
  olderThanDays: 0 | 30 | 91 | 182 | 365 | 730 | 1826
  show: 'all' | 'files' | 'folders'
}
interface SearchRow extends TopFileRow {
  isFolder: boolean
} // id is d<n> or f<n>
interface SearchResult {
  rows: SearchRow[]
  total: number
}
```

**Protocol and IPC:** a `search` request in [scanner-protocol.ts](../../../src/shared/scanner-protocol.ts), and a `side:search` channel in [ipc-contract.ts](../../../src/shared/ipc-contract.ts) plus preload, returning `SearchResult | null`. Main validates the criteria at the IPC boundary: text length, and every select value in its allowed set. Invalid criteria are rejected like other bad IPC input.

**Renderer:** `SearchView.tsx` built from `SideViewParts` (`SideViewTable`, `PaneMessage`, `SideViewError`, `ScanningNote`), and a `search` entry in `PANE_TABS`.

## 4. Errors

- A folder that no longer exists (`null`) shows the same message as the other side views.
- A failed request shows `SideViewError` with Retry, not the "no longer exists" message.
- A result that arrives after newer criteria is dropped (the latest request wins).

## 5. Testing

- Unit (worker): substring and wildcard matching, case, regex metacharacters taken literally, each filter alone and combined, folders vs files, the cap and `total`, and `topFiles` unchanged after the heap refactor.
- Perf: a search over a 2-million-file store finishes in under 500 ms, in the style of `tree-store.perf.test.ts`.
- IPC: criteria validation rejects out-of-set values and long text.
- Component: `SearchView` debounce, the empty-criteria hint, the status line, Ctrl+F, and stale results dropped.
- E2E: search a scanned fixture, then delete a result from the Search tab.
