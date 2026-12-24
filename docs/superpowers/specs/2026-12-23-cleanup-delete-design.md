# Delete button in the Cleanup tab (1.5.0)

## Problem

1.4.0 lists what is safe to clean up but cannot clean it: the owner has to open Explorer, and the
Explorer delete moves every file to the Recycle Bin one by one. That is slow for a folder with tens
of thousands of small files, and it frees no space until the Recycle Bin is emptied, which defeats
the point of a cleanup.

## Decision

A **Delete** button on every row marked safe (✓), beside "Open in Explorer". It asks for
confirmation, then removes the folder for good (no Recycle Bin).

- Rows marked careful (!) keep only "Open in Explorer". The Recycle Bin row has no button either:
  emptying it already has its own path.
- The button is off while a scan runs, because the list is then only a partial result.
- The confirmation (the existing `Dialog`) names the item, shows the full path and the size that
  will be freed, and says it is permanent and does not use the Recycle Bin.
- What is deleted depends on the rule that matched the folder: a rule by **name** (node_modules,
  `__pycache__`, `.gradle`, .NET `bin`/`obj`, Cargo `target`) removes the whole folder; a rule by
  **path** (Temp, browser caches, npm and pip caches, VS Code caches, D3DSCache, INetCache) removes
  only the contents and keeps the folder, because Windows and programs expect it to exist.
- Files in use are skipped, not fatal. The result says how many entries could not be removed.

## Safety

The renderer sends only a scan id and a node id. The main process:

1. takes the path from the scanner's tree (`resolveScanNode`), never from the renderer;
2. asks for a folder row that is not the root and not a drive root;
3. runs `cleanupItem` again on that path (siblings read from the parent) and accepts only an item
   that is `safe` and is not the Recycle Bin;
4. refuses a link or junction (`lstat`), and a path whose real path differs from the scanned path
   (a junction or SUBST drive somewhere in the chain). Failing to read the real path refuses too.

The decision lives in `src/main/cleanup/delete-cleanup.ts`, which is meant to be tested against
a real temporary folder (`delete-cleanup.test.ts`, still to be written: see the PR description). The shell handlers only resolve the node and refresh afterwards.

## Speed

Deleting uses a parallel tree removal (the entries of a folder are removed 16 at a time,
sub-folders are removed concurrently) instead of one `fs.rm`. The libuv thread pool is raised to 16
at start-up (`UV_THREADPOOL_SIZE`, only when not set), because its default of 4 would cap any
parallelism. **Not measured yet:** the gain over `fs.rm` on a large tree has not been timed, so it
is an expectation, not a result. Measure it on a real node_modules before claiming a speed-up.

After the delete the tree is refreshed once: the folder itself for a contents-only item (it still
exists), the containing folder for a whole-folder item (the same refresh the Explorer delete does;
refreshing a folder that no longer exists would add a "not found" error to the scan). Rows with
nothing left to free (0 size and 0 allocated) are no longer listed.

## Interface

- Channel `cleanup:delete`, `(scanId, nodeId)` returns
  `{ kind: 'deleted'; skipped: number } | { kind: 'refused' } | { kind: 'gone' }`. It throws while
  a scan is running (like `shell:delete`).
- Store: `deleteCleanup(nodeId)`; the Cleanup view refetches after the tree changes.

## Not done, on purpose

- No "move to Recycle Bin" option, no per-row undo: cache and build folders come back by
  themselves, and the confirmation names the path.
- No "delete all safe" button: one folder at a time keeps the blast radius small. It can come later.
- Careful items (Windows.old, SoftwareDistribution\Download, `$Windows.~BT`) stay with Explorer.
- Relocated Temp folders (changed `TEMP`) are found by path tail like in 1.4.0, so the same limits
  apply.

## Risks

- A wrong "safe" rule now deletes data; this is the reason for the re-check in the main process and
  the explicit confirmation. Rules are the 1.4.0 ones, unchanged.
- Browsers and editors keep caches open: their files are skipped and counted.
