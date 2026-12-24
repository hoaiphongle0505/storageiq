import { filetimeToMs } from '../win-find'

/**
 * One NTFS file record (a slot of the `$MFT`), decoded without touching the disk. The layout is
 * the on-disk one: header, update-sequence array, then attributes up to the 0xFFFFFFFF end marker.
 */

export const MFT_ROOT_RECORD = 5
/** Records below this are NTFS metafiles (`$MFT`, `$LogFile`, ...); the directory walk hides them. */
export const FIRST_USER_RECORD = 24

const ATTR_STANDARD_INFORMATION = 0x10
const ATTR_ATTRIBUTE_LIST = 0x20
const ATTR_FILE_NAME = 0x30
const ATTR_DATA = 0x80
const ATTR_REPARSE_POINT = 0xc0
const ATTR_END = 0xffffffff

const FLAG_IN_USE = 0x01
const FLAG_DIRECTORY = 0x02
const NAMESPACE_DOS = 2
const TWO_POW_32 = 2 ** 32

/** The tags the directory walk treats as links: counted at 0 bytes and never entered. */
export const IO_REPARSE_TAG_MOUNT_POINT = 0xa0000003
export const IO_REPARSE_TAG_SYMLINK = 0xa000000c

export interface MftName {
  /** Record number of the folder holding this name. */
  parent: number
  parentSequence: number
  /** Where the UTF-16LE name starts in the buffer handed to `parseRecord` (valid until reused). */
  nameOffset: number
  /** Length in UTF-16 code units. */
  nameLength: number
}

export interface MftRecord {
  inUse: boolean
  isDirectory: boolean
  sequence: number
  /** 0 for a base record, else the record number of the base this extension record belongs to. */
  base: number
  /** `$STANDARD_INFORMATION` last write time, ms since the epoch; 0 when absent. */
  modifiedMs: number
  /** The record has an `$ATTRIBUTE_LIST`: some attributes live in extension records. */
  hasAttributeList: boolean
  /** The unnamed `$DATA` stream started here (its first piece carries the size). */
  hasSize: boolean
  /** Logical size of the unnamed `$DATA` stream; 0 unless `hasSize`. */
  size: number
  /** Tag of the `$REPARSE_POINT`, 0 when none. */
  reparseTag: number
  /** All names except the DOS 8.3 ones (one per hard link, as the directory walk reports them). */
  names: MftName[]
  /** Run list of the unnamed non-resident `$DATA`: byte range in the buffer, or null. */
  dataRuns: { start: number; end: number } | null
}

export const isLinkTag = (tag: number): boolean =>
  tag === IO_REPARSE_TAG_SYMLINK || tag === IO_REPARSE_TAG_MOUNT_POINT

function u64(buf: Buffer, offset: number): number {
  return buf.readUInt32LE(offset) + buf.readUInt32LE(offset + 4) * TWO_POW_32
}

/** A file reference: 48-bit record number plus 16-bit sequence number. */
function reference(buf: Buffer, offset: number): { index: number; sequence: number } {
  return {
    index: buf.readUInt32LE(offset) + buf.readUInt16LE(offset + 4) * TWO_POW_32,
    sequence: buf.readUInt16LE(offset + 6),
  }
}

/**
 * Undoes the update-sequence protection in place: the last two bytes of every 512-byte stride were
 * replaced by a check value when the record was written. False when a stride does not carry it
 * (a torn or corrupt record).
 */
function applyFixups(buf: Buffer, start: number, recordSize: number): boolean {
  const usaOffset = buf.readUInt16LE(start + 4)
  const usaCount = buf.readUInt16LE(start + 6)
  const strides = usaCount - 1
  if (strides < 1 || usaOffset + usaCount * 2 > recordSize || recordSize % strides !== 0) {
    return false
  }
  const stride = recordSize / strides
  if (stride < 4) return false
  const check = buf.readUInt16LE(start + usaOffset)
  for (let i = 1; i <= strides; i += 1) {
    const at = start + i * stride - 2
    if (buf.readUInt16LE(at) !== check) return false
    buf.writeUInt16LE(buf.readUInt16LE(start + usaOffset + i * 2), at)
  }
  return true
}

/**
 * Decodes the record at `start`. Returns null for a slot that is not a record or fails its
 * fixups or is malformed (the caller counts it). The fixups are applied to `buf` in place. Names
 * point into `buf`, so copy them before the buffer is reused.
 */
export function parseRecord(buf: Buffer, start: number, recordSize: number): MftRecord | null {
  if (start + recordSize > buf.length || buf.toString('latin1', start, start + 4) !== 'FILE') {
    return null
  }
  if (!applyFixups(buf, start, recordSize)) return null
  const end = start + recordSize
  const flags = buf.readUInt16LE(start + 22)
  const used = Math.min(buf.readUInt32LE(start + 24), recordSize)
  const record: MftRecord = {
    inUse: (flags & FLAG_IN_USE) !== 0,
    isDirectory: (flags & FLAG_DIRECTORY) !== 0,
    sequence: buf.readUInt16LE(start + 16),
    base: reference(buf, start + 32).index,
    modifiedMs: 0,
    hasAttributeList: false,
    hasSize: false,
    size: 0,
    reparseTag: 0,
    names: [],
    dataRuns: null,
  }
  if (!record.inUse) return record

  let at = start + buf.readUInt16LE(start + 20)
  while (at + 8 <= start + used) {
    const type = buf.readUInt32LE(at)
    if (type === ATTR_END) break
    const length = buf.readUInt32LE(at + 4)
    if (length < 16 || length % 8 !== 0 || at + length > end) return null
    const nonResident = buf[at + 8] !== 0
    const named = buf[at + 9] !== 0
    let content = 0
    let contentSize = 0
    if (!nonResident) {
      contentSize = buf.readUInt32LE(at + 16)
      content = at + buf.readUInt16LE(at + 20)
      if (content + contentSize > at + length) return null
    }
    switch (type) {
      case ATTR_STANDARD_INFORMATION:
        if (!nonResident && contentSize >= 16) {
          record.modifiedMs = filetimeToMs(
            buf.readUInt32LE(content + 8),
            buf.readUInt32LE(content + 12),
          )
        }
        break
      case ATTR_ATTRIBUTE_LIST:
        record.hasAttributeList = true
        break
      case ATTR_FILE_NAME:
        if (!nonResident && contentSize >= 66) {
          const nameLength = buf[content + 64] ?? 0
          const namespace = buf[content + 65] ?? 0
          if (nameLength > 0 && namespace !== NAMESPACE_DOS && 66 + nameLength * 2 <= contentSize) {
            const parent = reference(buf, content)
            record.names.push({
              parent: parent.index,
              parentSequence: parent.sequence,
              nameOffset: content + 66,
              nameLength,
            })
          }
        }
        break
      case ATTR_DATA:
        // Only the unnamed stream counts (alternate streams do not show in a directory listing),
        // and only its first piece (starting at VCN 0) knows the size.
        if (!named) {
          if (!nonResident) {
            record.hasSize = true
            record.size = contentSize
          } else if (u64(buf, at + 16) === 0) {
            record.hasSize = true
            record.size = u64(buf, at + 48)
            record.dataRuns = { start: at + buf.readUInt16LE(at + 32), end: at + length }
          }
        }
        break
      case ATTR_REPARSE_POINT:
        if (!nonResident && contentSize >= 4) record.reparseTag = buf.readUInt32LE(content)
        break
    }
    at += length
  }
  return record
}
