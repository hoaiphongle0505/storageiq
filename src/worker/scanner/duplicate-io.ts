import { createHash } from 'node:crypto'
import { open } from 'node:fs/promises'
import type { DuplicateIo } from './duplicates'

const FILE_ATTRIBUTE_DIRECTORY = 0x10
const FILE_ATTRIBUTE_REPARSE_POINT = 0x400
const FILE_ATTRIBUTE_OFFLINE = 0x1000
const FILE_ATTRIBUTE_RECALL_ON_OPEN = 0x40000
const FILE_ATTRIBUTE_RECALL_ON_DATA_ACCESS = 0x400000
const INVALID_FILE_ATTRIBUTES = 0xffffffff

/**
 * Attributes that mean opening the file may fetch it from somewhere else (OneDrive and other cloud
 * placeholders, offline storage) or that it is not a plain file. Such a file is never opened.
 */
const NOT_LOCAL =
  FILE_ATTRIBUTE_DIRECTORY |
  FILE_ATTRIBUTE_REPARSE_POINT |
  FILE_ATTRIBUTE_OFFLINE |
  FILE_ATTRIBUTE_RECALL_ON_OPEN |
  FILE_ATTRIBUTE_RECALL_ON_DATA_ACCESS

/** Whether a file with these `GetFileAttributesW` attributes is safe to open and read. */
export function isLocalAttributes(attributes: number): boolean {
  return attributes !== INVALID_FILE_ATTRIBUTES && (attributes & NOT_LOCAL) === 0
}

const CHUNK_BYTES = 1 << 20

/**
 * The real disk access of the duplicate finder. koffi (`GetFileAttributesW`) is loaded on first
 * use, so a broken native module fails the search, not the scanner's start. A file whose
 * attributes cannot be read counts as not local, so when in doubt it is not opened.
 */
export function createDuplicateIo(): DuplicateIo {
  let attributes: Promise<(file: string) => number> | null = null
  const loadAttributes = (): Promise<(file: string) => number> => {
    attributes ??= import('koffi').then(({ default: koffi }) => {
      const GetFileAttributesW = koffi
        .load('kernel32.dll')
        .func('uint32_t __stdcall GetFileAttributesW(const char16_t *path)')
      return (file: string) => GetFileAttributesW(file) as number
    })
    return attributes
  }

  return {
    async isLocal(file) {
      try {
        return isLocalAttributes((await loadAttributes())(file))
      } catch {
        return false
      }
    },

    async hash(file, limit, signal) {
      let handle
      try {
        handle = await open(file, 'r')
      } catch {
        return null
      }
      try {
        const hash = createHash('sha256')
        const chunk = Buffer.allocUnsafe(CHUNK_BYTES)
        let total = 0
        while (total < limit) {
          if (signal.aborted) return null
          const { bytesRead } = await handle.read(
            chunk,
            0,
            Math.min(CHUNK_BYTES, limit - total),
            null,
          )
          if (bytesRead === 0) break
          hash.update(chunk.subarray(0, bytesRead))
          total += bytesRead
        }
        return hash.digest('hex')
      } catch {
        return null
      } finally {
        await handle.close().catch(() => undefined)
      }
    },
  }
}
