import { FIRST_USER_RECORD, isLinkTag, MFT_ROOT_RECORD, type MftRecord } from './mft-records'

export const ENTRY_DIRECTORY = 1
export const ENTRY_LINK = 2
/** `parent` of a name whose parent record number does not fit in 32 bits. */
export const NO_PARENT = 0xffffffff

/**
 * Every name found in the file table, as parallel typed arrays (about 40 bytes per name plus its
 * characters), so a few million entries cost no more than the tree itself and can be moved
 * between threads without copying.
 */
export interface MftTable {
  /** Number of record slots in the table: record numbers are below this. */
  recordCount: number
  /** Sequence number of each in-use base record, indexed by record number. */
  sequence: Uint16Array
  count: number
  record: Uint32Array
  parent: Uint32Array
  parentSequence: Uint16Array
  flags: Uint8Array
  size: Float64Array
  modified: Float64Array
  /** `count + 1` offsets into `names`, in UTF-16 code units. */
  nameStart: Uint32Array
  names: Uint16Array
  /** Slots that were not valid records (failed their fixups or were malformed). */
  rejected: number
}

interface Fragment {
  hasSize: boolean
  size: number
  reparseTag: number
}

const INITIAL_ENTRIES = 1 << 16
const INITIAL_CHARS = 1 << 20

function grown<T extends Uint8Array | Uint16Array | Uint32Array | Float64Array>(
  array: T,
  length: number,
): T {
  const next = new (array.constructor as new (n: number) => T)(length)
  next.set(array)
  return next
}

export interface TableBuilder {
  /** Adds the record at slot `index`; `buf` still holds the names `record` points to. */
  add(index: number, buf: Buffer, record: MftRecord): void
  reject(): void
  finish(): MftTable
}

export function createTableBuilder(recordCount: number): TableBuilder {
  const sequence = new Uint16Array(recordCount)
  let capacity = INITIAL_ENTRIES
  let count = 0
  let rejected = 0
  let recordOf = new Uint32Array(capacity)
  let parent = new Uint32Array(capacity)
  let parentSequence = new Uint16Array(capacity)
  let flags = new Uint8Array(capacity)
  let size = new Float64Array(capacity)
  let modified = new Float64Array(capacity)
  let nameStart = new Uint32Array(capacity + 1)
  let charCapacity = INITIAL_CHARS
  let chars = 0
  let names = new Uint16Array(charCapacity)
  let nameBytes = Buffer.from(names.buffer)
  // Pieces of a file that live in extension records, and where its names are in the table.
  const fragments = new Map<number, Fragment>()
  const listed = new Map<number, { first: number; count: number }>()

  const grow = (): void => {
    capacity *= 2
    recordOf = grown(recordOf, capacity)
    parent = grown(parent, capacity)
    parentSequence = grown(parentSequence, capacity)
    flags = grown(flags, capacity)
    size = grown(size, capacity)
    modified = grown(modified, capacity)
    nameStart = grown(nameStart, capacity + 1)
  }

  return {
    add(index, buf, record) {
      if (!record.inUse) return
      if (record.base !== 0) {
        fragments.set(record.base, {
          hasSize: record.hasSize,
          size: record.size,
          reparseTag: record.reparseTag,
        })
        return
      }
      if (index >= recordCount) return
      if (index < FIRST_USER_RECORD && index !== MFT_ROOT_RECORD) return
      sequence[index] = record.sequence
      const link = isLinkTag(record.reparseTag)
      const first = count
      for (const name of record.names) {
        if (count === capacity) grow()
        if (chars + name.nameLength > charCapacity) {
          charCapacity = Math.max(charCapacity * 2, chars + name.nameLength)
          names = grown(names, charCapacity)
          nameBytes = Buffer.from(names.buffer)
        }
        buf.copy(nameBytes, chars * 2, name.nameOffset, name.nameOffset + name.nameLength * 2)
        recordOf[count] = index
        parent[count] = name.parent < NO_PARENT ? name.parent : NO_PARENT
        parentSequence[count] = name.parentSequence
        flags[count] = (record.isDirectory ? ENTRY_DIRECTORY : 0) | (link ? ENTRY_LINK : 0)
        size[count] = record.isDirectory || link ? 0 : record.size
        modified[count] = record.modifiedMs
        nameStart[count] = chars
        chars += name.nameLength
        count += 1
      }
      if (record.hasAttributeList && count > first)
        listed.set(index, { first, count: count - first })
    },
    reject() {
      rejected += 1
    },
    finish() {
      // shortcut: names kept only in extension records are not listed (a file with dozens of hard
      // links); the compare script shows how many names differ from the directory walk.
      for (const [base, fragment] of fragments) {
        const rows = listed.get(base)
        if (rows === undefined) continue
        for (let row = rows.first; row < rows.first + rows.count; row += 1) {
          const isDirectory = ((flags[row] ?? 0) & ENTRY_DIRECTORY) !== 0
          if (fragment.reparseTag !== 0 && isLinkTag(fragment.reparseTag)) {
            flags[row] = (flags[row] ?? 0) | ENTRY_LINK
            size[row] = 0
          } else if (fragment.hasSize && !isDirectory && ((flags[row] ?? 0) & ENTRY_LINK) === 0) {
            if ((size[row] ?? 0) === 0) size[row] = fragment.size
          }
        }
      }
      nameStart[count] = chars
      return {
        recordCount,
        sequence,
        count,
        record: recordOf.slice(0, count),
        parent: parent.slice(0, count),
        parentSequence: parentSequence.slice(0, count),
        flags: flags.slice(0, count),
        size: size.slice(0, count),
        modified: modified.slice(0, count),
        nameStart: nameStart.slice(0, count + 1),
        names: names.slice(0, chars),
        rejected,
      }
    },
  }
}

/** The buffers of a table, for a transfer list when it is posted to another thread. */
export function tableBuffers(table: MftTable): ArrayBuffer[] {
  return [
    table.sequence,
    table.record,
    table.parent,
    table.parentSequence,
    table.flags,
    table.size,
    table.modified,
    table.nameStart,
    table.names,
  ].map((array) => array.buffer as ArrayBuffer)
}
