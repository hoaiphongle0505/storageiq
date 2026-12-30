# Honest totals — design

Status: approved by the owner on 2026-12-30 (chat). Branch `feat/honest-totals`, from `main` after 1.5.0.

## Goal

Make the numbers StorageIQ shows agree with what is really on the disk, and say so where they cannot.
Three independent pieces, built and committed in this order.

## 1. Reconcile with the drive

- When the scanned root is a whole drive and the scan is complete, the status bar adds a line:
  "Scanned 412 GB of 438 GB in use. 26 GB could not be counted." The numbers are
  `allocatedBytes` against `totalBytes - freeBytes` from `drive:info`.
- Hidden for a folder scan, a canceled scan, a failed scan, and when the difference is under 1% of the
  drive or negative (compression, sparse files and cloud placeholders can make the scan the larger number).
- No scanner change: the renderer already holds both numbers.
- The line has a tooltip that names the usual causes: folders Windows denies (System Volume Information),
  space used by the file system itself, and files changed during the scan.

## 2. Files that are only in the cloud

- `FindFirstFileExW` already returns `dwFileAttributes`. A file with `FILE_ATTRIBUTE_OFFLINE`,
  `RECALL_ON_OPEN` or `RECALL_ON_DATA_ACCESS` is a cloud placeholder (OneDrive Files On-Demand).
- `ListedEntry.flags` (new, optional) carries `FILE_FLAG_CLOUD = 1`. The walker batch gets a `flags`
  byte per record, and `WalkSink.file` a trailing `flags` argument.
- `TreeStore` keeps one flag byte per file (22 bytes per file instead of 21). A cloud file keeps its
  logical Size and has Allocated 0, because it takes no space on this disk. All roll-ups follow from that.
- The status bar shows "N files are only in the cloud" after a scan when N > 0.
- Never opens a file (same rule as before).

## 3. Hardlinks, in WinSxS only

- `C:\Windows\WinSxS` holds almost every hardlink on a normal PC; Explorer counts each link in full.
- For a directory at or below `<drive>:\Windows\WinSxS`, the lister opens the directory once with
  `CreateFileW(FILE_FLAG_BACKUP_SEMANTICS)` and reads it with `GetFileInformationByHandleEx`
  (`FileIdExtdDirectoryInfo`). That returns each entry's size, attributes, times and file ID in one call,
  with no per-file open. Every other directory keeps `FindFirstFileExW`, so scan speed elsewhere is unchanged.
- `ListedEntry.fileId` (new, optional `bigint`) is the low 64 bits of the file ID, only when the high 64
  bits are zero (NTFS). The batch carries it in a `BigUint64Array` (0n = none).
- The thread that applies the results (the pool coordinator, or `walk.ts`) keeps a `Set<bigint>` of IDs
  seen in this scan. A file whose ID was already seen is added with size 0 and `FILE_FLAG_LINKED = 2`,
  so it still appears in the tree but is counted once. The file that carries the bytes is the first one
  applied, so it can differ between scans; the total does not.
- Any failure (access denied, unsupported file system, API error) falls back to the normal listing for
  that directory, so a scan never fails because of this.
- The status bar adds "N hardlinked files counted once" when N > 0.

## Not in this change

Hardlinks outside WinSxS, NTFS compression and sparse-file real size, per-folder cloud totals,
and any change to the MFT branch (`v1.6-mft-scan`, PR #11).

## Tests

- Unit: the tree store (flags, Allocated 0 for cloud files, linked files add 0), the batch round trip
  (flags and file IDs), the file-ID set, the status-bar line and its hide rules, English and Vietnamese text.
- Windows: a real temp directory with a hardlink (`fs.linkSync`, no admin) listed through the file-ID path
  gives two entries with the same ID; a directory that cannot be opened falls back.
- The 1M-file perf cases still pass within their limits.

## Docs

CHANGELOG `[Unreleased]`, README status line, and ROADMAP (the "read the real size of locked system
files" item is already done through `FindFirstFileExW`; mark it so).
