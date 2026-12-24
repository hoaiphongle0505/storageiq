import { realpath as realpathCallback } from 'node:fs'
import { lstat, readdir, rmdir, unlink } from 'node:fs/promises'
import path from 'node:path'
import { promisify } from 'node:util'
import { cleanupItem, deletesContentsOnly, isCleanupDeletable } from '@shared/known-items'
import type { CleanupDeleteOutcome } from '@shared/ipc-contract'
import { mapLimit } from '../ipc/map-limit'

/** `fs.realpath.native`: resolves junctions, symlinks and SUBST drives like the Explorer path check. */
const realpath = promisify(realpathCallback.native)

/** Entries of one folder removed at the same time (the thread pool is raised to match, see index.ts). */
export const DELETE_IN_FLIGHT = 16

interface Counter {
  skipped: number
}

const isDriveRoot = (target: string): boolean => /^[A-Za-z]:\\?$/.test(target)

/**
 * Removes everything below `dir` (and `dir` itself unless `keepRoot`). Files are unlinked in
 * parallel; a folder that is a link is unlinked, never entered. Anything that cannot be removed
 * (in use, no access) is counted and skipped, so one locked file never stops the rest.
 */
async function removeTree(dir: string, counter: Counter, keepRoot: boolean): Promise<void> {
  let names: import('node:fs').Dirent[]
  try {
    names = await readdir(dir, { withFileTypes: true })
  } catch {
    counter.skipped += 1
    return
  }
  await mapLimit(names, DELETE_IN_FLIGHT, async (entry) => {
    const child = path.join(dir, entry.name)
    try {
      if (entry.isDirectory()) await removeTree(child, counter, false)
      else await unlink(child)
    } catch (error) {
      if ((error as NodeJS.ErrnoException).code === 'ENOENT') return
      counter.skipped += 1
    }
  })
  if (keepRoot) return
  try {
    await rmdir(dir)
  } catch (error) {
    if ((error as NodeJS.ErrnoException).code !== 'ENOENT') counter.skipped += 1
  }
}

/** Case-insensitive, separator-normalised, so `C:/x` and `c:\x\` compare equal. */
const same = (a: string, b: string): boolean =>
  path
    .normalize(a)
    .replace(/[\\/]+$/, '')
    .toLowerCase() ===
  path
    .normalize(b)
    .replace(/[\\/]+$/, '')
    .toLowerCase()

/**
 * Deletes one Cleanup folder after re-checking, in the main process, that it still is what the
 * Cleanup tab said: a safe item matched by the same rules, a real folder (not a link), reached
 * without a junction on the way. Any doubt is `refused`; nothing is deleted then.
 */
export async function deleteCleanupFolder(target: string): Promise<CleanupDeleteOutcome> {
  if (isDriveRoot(target)) return { kind: 'refused' }
  let info
  try {
    info = await lstat(target)
  } catch (error) {
    const code = (error as NodeJS.ErrnoException).code
    return code === 'ENOENT' || code === 'ENOTDIR' ? { kind: 'gone' } : { kind: 'refused' }
  }
  if (!info.isDirectory() || info.isSymbolicLink()) return { kind: 'refused' }
  try {
    if (!same(await realpath(target), target)) return { kind: 'refused' }
  } catch {
    return { kind: 'refused' }
  }
  const parent = path.dirname(target)
  let siblings: string[] = []
  try {
    siblings = await readdir(parent)
  } catch {
    // project rules (bin, obj, target) then cannot match, which refuses them
  }
  const item = cleanupItem(
    path.basename(target),
    () => target,
    () => siblings,
  )
  if (item === undefined || !isCleanupDeletable(item)) return { kind: 'refused' }
  const contentsOnly = deletesContentsOnly(item.id)
  const counter: Counter = { skipped: 0 }
  await removeTree(target, counter, contentsOnly)
  return { kind: 'deleted', skipped: counter.skipped, contentsOnly }
}
