# Cleanup tab (1.4.0)

## Problem

After a scan the owner and the users cannot tell what is safe to delete. 1.3.0 marks about twenty
well-known items by name, but a person still has to open folder after folder to find them, and the
biggest safe items (Temp, browser caches, build folders) are ambiguous by name, so they are not
marked at all.

## Decision

A **Cleanup** tab in the bottom pane, beside Age and Search. It lists the known cache, temp and
build folders below the treemap folder, biggest first, each with its level mark (safe, careful), a
one-line "what it is", size, allocated size and folder, and a total for each level.

It only lists. A row has an "Open in Explorer" button and the Explorer context menu on right-click,
so Windows does the deleting (to the Recycle Bin, with its own prompts) through the existing
`shell:context-menu` path. There is no delete button of our own.

## How a folder is recognised

`cleanupItem(name, path, siblings)` in `src/shared/known-items.ts`, in this order:

1. By name: an item flagged `cleanup` (the safe name marks, Windows.old, `$Windows.~BT`).
2. By place: the tail of the path, where `*` is any one folder (`AppData\Local\Temp`,
   `Windows\Temp`, Chrome and Edge `User Data\*\Cache`, Firefox `Profiles\*\cache2`, npm, pip, VS
   Code, D3DSCache, `SoftwareDistribution\Download`).
3. By project: `bin` and `obj` beside a .csproj, .vbproj or .fsproj, and `target` beside a
   Cargo.toml.

The path and the sibling files are asked for only when the name could fit a rule. `keep` items and
plain name marks such as AppData never qualify. A match is not entered, so a node_modules inside a
node_modules is counted once.

The scanner (`cleanupFolders` in `src/worker/scanner/side-views.ts`) walks the folders below the
treemap folder; it is cached by the tree revision like the other side views and ranked by the Mode
like Top files. New channel `side:cleanup`, query `cleanup`, store method `fetchCleanup`.

## Not done, on purpose

- No delete button. A wrong "safe" entry would then lose data without the Windows prompt.
- No files (MEMORY.DMP, thumbnail caches): folders cover the big items.
- No duplicates or "old and large files": much larger, and the Age tab already shows age.
- No badge in the tree for the path and project items: the tree row has the name only.
- No CSV copy for this tab.

## Risks

- A list of "safe" folders can be wrong on an unusual machine. Items we are not sure about are
  `careful`, and the tab says it is a guide.
- Rules are for the default Windows layout; moved profile folders are found by path tail, so they
  still match, but a relocated Temp (changed `TEMP` variable) does not.
