# Fast scan from the NTFS file table (1.6.0)

## Problem

Scanning a whole system drive takes about ten minutes on the owner's machine (1.6 million files,
about 400,000 folders). The scan lists every folder with `FindFirstFileExW`, so its cost is one
directory open per folder. Measured here: an open costs 0.5 to 2 ms, and a folder with few entries
(WinSxS, 190,000 folders) ran at about 550 files/s even with a warm cache. Threads help where
folders are big (Program Files: about 35,000 files/s with 7 threads, ten times one thread) but do
not remove the per-folder cost. Numbers were noisy: another install was running on the machine
and runs varied by 3 to 7 times.

A tool that reads the NTFS file table (`$MFT`) directly does not open folders at all. That needs
administrator rights.

## Decision

When the app runs as administrator and the scan is of a whole NTFS drive, read the `$MFT` and
build the tree from it. In every other case the scan is the one it is today.

- **Elevation:** the existing Options setting "Run as administrator" (compatibility layer flag)
  stays the only way to get admin rights. No new button, no per-scan UAC prompt.
- **Hint:** when a whole-drive scan finishes without admin rights and the build is not the Store
  build, the status line says that running as administrator makes this scan much faster, and where
  the setting is. The Store build has no such setting and shows nothing.
- **Fallback:** any failure before the tree is written (access denied, not NTFS, BitLocker locked,
  an unreadable or inconsistent file table) falls back to the normal parallel walk. The reason is
  logged, not shown.
- **Not used for:** a folder scan, Refresh, other file systems, network paths.

## Architecture

It plugs in where `walkParallel` is called in `scanner-host.ts`: a new `walkMft(root, handle,
sink, signal)` is tried first for a drive root; a `MftUnavailableError` means "use the walk". The
tree, the side views and the UI do not change.

Units, each testable alone:

- `src/worker/scanner/mft/mft-records.ts`, pure: one MFT record (usually 1,024 bytes) to
  `{ reference, parent, name, isDirectory, isLink, size, modifiedMs }`.
  - Applies the update-sequence fixups first; a record that fails them is skipped and counted.
  - Reads `$STANDARD_INFORMATION` (times), `$FILE_NAME` (parent and name; the Win32 or POSIX name
    wins over the DOS 8.3 name; one entry per hard link, as the walk reports each name), the
    unnamed `$DATA` stream (size; resident or non-resident) and `$REPARSE_POINT` (symlink and
    mount-point tags are links, counted as 0 bytes and never entered, like today).
  - Records of a file that has an `$ATTRIBUTE_LIST` keep their data in extension records; those are
    merged into the base record by its reference.
  - Metafiles below record 24 (`$MFT`, `$LogFile`, ...) are skipped except the root (record 5),
    because the walk does not list them either.
- `src/worker/scanner/mft/mft-volume.ts`, koffi: opens `\\.\C:` read-only, gets the volume data
  (`FSCTL_GET_NTFS_VOLUME_DATA`), reads record 0 to learn where the table lies (its extents can be
  fragmented), then reads the extents in blocks of a few MB aligned to the sector size and hands the
  records to the parser. Checks the abort flag between blocks.
- `src/worker/scanner/mft/mft-tree.ts`: groups entries by parent and emits them through the
  existing `WalkSink` from the root downwards (`folder`, `file`, `error`, `visiting`). Entries whose
  parent is missing or is not a folder are dropped; a sequence-number mismatch drops the entry.
- `src/worker/scanner/mft/mft-worker.ts`: runs the reading and parsing on a worker thread (like the
  walker) and sends the parsed arrays back; the coordinator thread stays the only writer of the
  tree. Nothing is written to the tree until the whole table was read and checked, so a failure
  leaves it untouched and the fallback starts clean.

What the user sees: no rows appear while the table is read (the progress line says the file table
is being read), then the whole tree appears at once. Sizes are the logical sizes, as today; the
Allocated column is still derived from them. The scan result says which method ran, and the About
or log line for support can tell.

## Verification

- Unit tests with synthetic records built to the NTFS layout (fixups, resident and non-resident
  data, hard links, DOS names, extension records, reparse points, orphans).
- `mft-tree` emit order and counts against the same fixture walked by the normal walk.
- `scanner-host` tests with a fake `walkMft`: success, `MftUnavailableError` falls back, abort.
- `scripts/compare-mft.mjs`: run elevated on a real drive, it scans with both methods and prints
  differences in files, folders and total size. This is the only check against a real table and it
  needs UAC; the owner runs it or approves a run first. Differences must be explained (files created
  during the run, short-lived names) before release.

## Not done, on purpose

- No incremental updates, no USN journal watching.
- No allocated size from the table (compressed and sparse files differ); logical size only.
- No scan of folders through the table, and no non-NTFS file systems.
- No "restart as administrator" button.
- No change to Refresh: it uses the normal walk.

## Risks

- The only reliable test is on a real drive with admin rights, so a bug may survive until the
  compare script is run. Release only after a clean compare on the owner's C: drive.
- Reading a raw volume may trigger an antivirus or EDR alert on a managed machine.
- The tree appears only at the end, so a scan that fails late wastes the time already spent before
  the fallback walk starts.
- An 8 GB file table or a 4 GB+ record count needs care with memory: parse into typed arrays, not
  objects. A size limit with fallback is part of the work.

## As built

Where the build differs from or adds to the design above:

- `mft-table.ts` (new): the parsed names as typed arrays plus the merge of extension records, and `mft-errors.ts` holds `MftUnavailableError` with a reason (`denied`, `not-ntfs`, `unsupported`, `failed`). `mft-walk.ts` is the `walkMft` the host calls.
- Elevation is not tested separately: opening `\\.\C:` for reading fails with "access denied" without administrator rights, and that is the `denied` outcome. A drive that is not NTFS is detected first (`GetVolumeInformationW`), so only an NTFS drive without rights gets the hint.
- `ScanDone.mft` is `used`, `denied` or `fallback`, set only for a whole-drive scan; the renderer shows the hint when it is `denied` and the build is not the Store build. The reason for a fallback goes to the scanner's log (`[scanner] file table not used ...`), and so do the counts of a successful read.
- `STORAGEIQ_NO_MFT=1` makes the scanner skip the file table (support and comparing).
- Limits that fall back to the walk (each marked `shortcut:` in the code): a record larger than a cluster, a file table whose run list does not fit record 0, more than 16 Mi records. Names that live only in extension records (a file with dozens of hard links) are not listed.
- `scripts/compare-mft.mjs <drive> [--mft-only]` builds the real modules and prints times, totals, and the folders where the two methods differ. It has not been run on a real table yet: it needs an elevated terminal.
