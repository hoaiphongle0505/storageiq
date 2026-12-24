import { MftUnavailableError } from './mft-errors'
import { parseRecord } from './mft-records'
import { createTableBuilder, type MftTable } from './mft-table'

/**
 * Reads the `$MFT` of an NTFS volume. The orchestration (`readMftTable`) only needs a
 * `VolumeReader`, so it is tested with a fake volume; `openVolumeReader` is the koffi one and
 * needs administrator rights.
 */

export interface VolumeReader {
  /** `FSCTL_GET_NTFS_VOLUME_DATA`; throws `MftUnavailableError('not-ntfs')` on another file system. */
  volumeData(): Buffer
  /** Reads `length` bytes at `offset`; both are multiples of the sector size. */
  read(offset: number, length: number): Buffer
  close(): void
}

export interface VolumeData {
  bytesPerSector: number
  bytesPerCluster: number
  bytesPerRecord: number
  mftValidLength: number
  mftStartLcn: number
}

export interface Extent {
  lcn: number
  clusters: number
}

/** Bytes read per call: large enough to keep the disk busy, small enough to abort quickly. */
export const READ_CHUNK_BYTES = 4 * 1024 * 1024
/**
 * shortcut: a table of more than this many slots (16 GiB at 1 KiB each) is not read (memory for
 * the tables); the walk takes over. Raise it if a real volume needs it.
 */
export const MAX_RECORDS = 16 * 1024 * 1024
const TWO_POW_32 = 2 ** 32

const u64 = (buf: Buffer, offset: number): number =>
  buf.readUInt32LE(offset) + buf.readUInt32LE(offset + 4) * TWO_POW_32

export function parseVolumeData(buf: Buffer): VolumeData {
  if (buf.length < 72) throw new MftUnavailableError('failed', 'volume data is too short')
  return {
    bytesPerSector: buf.readUInt32LE(40),
    bytesPerCluster: buf.readUInt32LE(44),
    bytesPerRecord: buf.readUInt32LE(48),
    mftValidLength: u64(buf, 56),
    mftStartLcn: u64(buf, 64),
  }
}

/** Decodes an NTFS run list (`start` to `end` in `buf`) into absolute extents. */
export function parseRunList(buf: Buffer, start: number, end: number): Extent[] {
  const extents: Extent[] = []
  let at = start
  let lcn = 0
  while (at < end && buf[at] !== 0) {
    const header = buf[at] ?? 0
    const lengthSize = header & 0x0f
    const offsetSize = header >> 4
    at += 1
    if (lengthSize === 0 || offsetSize === 0 || offsetSize > 8) {
      // A sparse run (no offset) never belongs to the file table.
      throw new MftUnavailableError('failed', 'unexpected run in the file table run list')
    }
    if (at + lengthSize + offsetSize > end) {
      throw new MftUnavailableError('failed', 'the file table run list is cut short')
    }
    if (lengthSize > 6) throw new MftUnavailableError('failed', 'run length out of range')
    const clusters = buf.readUIntLE(at, lengthSize)
    at += lengthSize
    // Signed, little endian, up to 8 bytes: Number is exact below 2^53, far beyond any volume.
    const delta = offsetSize <= 6 ? buf.readIntLE(at, offsetSize) : Number(buf.readBigInt64LE(at))
    at += offsetSize
    lcn += delta
    if (!Number.isSafeInteger(clusters) || lcn < 0) {
      throw new MftUnavailableError('failed', 'the file table run list is out of range')
    }
    extents.push({ lcn, clusters })
  }
  return extents
}

/**
 * Reads the whole table through `reader` and returns it, or null when `aborted()` turns true.
 * Throws `MftUnavailableError` when the table cannot be used (nothing has reached the tree then).
 */
export function readMftTable(reader: VolumeReader, aborted: () => boolean): MftTable | null {
  const volume = parseVolumeData(reader.volumeData())
  const { bytesPerSector, bytesPerCluster, bytesPerRecord } = volume
  if (
    bytesPerSector < 512 ||
    bytesPerRecord < 512 ||
    bytesPerCluster < bytesPerRecord || // shortcut: a record that could span two extents is not handled
    bytesPerCluster % bytesPerRecord !== 0 ||
    bytesPerCluster % bytesPerSector !== 0
  ) {
    throw new MftUnavailableError('unsupported', 'unusual NTFS geometry')
  }

  // Record 0 describes the table itself: where its pieces lie on the disk.
  const first = reader.read(volume.mftStartLcn * bytesPerCluster, bytesPerRecord)
  const record = parseRecord(first, 0, bytesPerRecord)
  if (record === null || !record.inUse || record.dataRuns === null) {
    throw new MftUnavailableError('failed', 'the first file table record is unreadable')
  }
  const extents = parseRunList(first, record.dataRuns.start, record.dataRuns.end)
  const covered = extents.reduce((sum, e) => sum + e.clusters, 0) * bytesPerCluster
  const total = Math.min(volume.mftValidLength, record.size)
  if (covered < total) {
    // shortcut: a table so fragmented that its run list spills into extension records.
    throw new MftUnavailableError('unsupported', 'the file table run list does not fit its record')
  }
  const recordCount = Math.floor(total / bytesPerRecord)
  if (recordCount < 32 || recordCount > MAX_RECORDS) {
    throw new MftUnavailableError('unsupported', `${recordCount} file table records`)
  }

  const builder = createTableBuilder(recordCount)
  const chunk = Math.max(bytesPerCluster, READ_CHUNK_BYTES - (READ_CHUNK_BYTES % bytesPerCluster))
  let logical = 0
  for (const extent of extents) {
    const extentBytes = Math.min(extent.clusters * bytesPerCluster, total - logical)
    for (let done = 0; done < extentBytes; done += chunk) {
      if (aborted()) return null
      const length = Math.min(chunk, extentBytes - done)
      const buf = reader.read(extent.lcn * bytesPerCluster + done, length)
      for (let at = 0; at + bytesPerRecord <= buf.length; at += bytesPerRecord) {
        const index = (logical + done + at) / bytesPerRecord
        const parsed = parseRecord(buf, at, bytesPerRecord)
        if (parsed !== null) builder.add(index, buf, parsed)
        else if (buf.toString('latin1', at, at + 4) === 'FILE') builder.reject()
      }
    }
    logical += extentBytes
    if (logical >= total) break
  }
  const table = builder.finish()
  if (!table.record.includes(5)) {
    throw new MftUnavailableError('failed', 'the file table has no root folder')
  }
  return table
}

// ---- koffi ------------------------------------------------------------------------------------

const GENERIC_READ = 0x80000000
const FILE_SHARE_READ_WRITE = 3
const OPEN_EXISTING = 3
const FSCTL_GET_NTFS_VOLUME_DATA = 0x00090064
const ERROR_ACCESS_DENIED = 5
const ERROR_INVALID_FUNCTION = 1
const INVALID_HANDLE = -1

/** The file system name of a drive root such as `C:\`, or null when it cannot be read. */
export async function fileSystemName(root: string): Promise<string | null> {
  const { default: koffi } = await import('koffi')
  const kernel32 = koffi.load('kernel32.dll')
  const getInfo = kernel32.func(
    'int __stdcall GetVolumeInformationW(const char16_t *root, void *name, uint32_t nameSize, ' +
      'void *serial, void *maxComponent, void *flags, void *fsName, uint32_t fsNameSize)',
  )
  const fsName = Buffer.alloc(64)
  if (getInfo(root, null, 0, null, null, null, fsName, 32) === 0) return null
  return fsName.toString('utf16le').split('\0')[0] ?? null
}

/** Opens `path` (a volume such as `\\.\C:`, or any file in tests) for reading, with koffi. */
export async function openVolumeReader(path: string): Promise<VolumeReader> {
  const { default: koffi } = await import('koffi')
  const kernel32 = koffi.load('kernel32.dll')
  const createFile = kernel32.func(
    'intptr_t __stdcall CreateFileW(const char16_t *name, uint32_t access, uint32_t share, ' +
      'void *security, uint32_t disposition, uint32_t flags, intptr_t template)',
  )
  const setPointer = kernel32.func(
    'int __stdcall SetFilePointerEx(intptr_t file, int64_t distance, void *newPosition, uint32_t method)',
  )
  const readFile = kernel32.func(
    'int __stdcall ReadFile(intptr_t file, void *buffer, uint32_t bytes, _Out_ uint32_t *read, ' +
      'void *overlapped)',
  )
  const ioctl = kernel32.func(
    'int __stdcall DeviceIoControl(intptr_t file, uint32_t code, void *in, uint32_t inSize, ' +
      'void *out, uint32_t outSize, _Out_ uint32_t *returned, void *overlapped)',
  )
  const closeHandle = kernel32.func('int __stdcall CloseHandle(intptr_t handle)')
  const lastError = kernel32.func('uint32_t __stdcall GetLastError()')

  const handle = Number(
    createFile(path, GENERIC_READ, FILE_SHARE_READ_WRITE, null, OPEN_EXISTING, 0, 0),
  )
  if (handle === INVALID_HANDLE) {
    const code = Number(lastError())
    throw new MftUnavailableError(
      code === ERROR_ACCESS_DENIED ? 'denied' : 'failed',
      `cannot open ${path} (error ${code})`,
    )
  }
  return {
    volumeData() {
      const out = Buffer.alloc(512)
      const returned = [0]
      if (
        ioctl(handle, FSCTL_GET_NTFS_VOLUME_DATA, null, 0, out, out.length, returned, null) === 0
      ) {
        const code = Number(lastError())
        throw new MftUnavailableError(
          code === ERROR_INVALID_FUNCTION ? 'not-ntfs' : 'failed',
          `volume data failed (error ${code})`,
        )
      }
      return out.subarray(0, returned[0])
    },
    read(offset, length) {
      const out = Buffer.alloc(length)
      const read = [0]
      if (
        setPointer(handle, offset, null, 0) === 0 ||
        readFile(handle, out, length, read, null) === 0
      ) {
        throw new MftUnavailableError(
          'failed',
          `read at ${offset} failed (error ${Number(lastError())})`,
        )
      }
      return out.subarray(0, read[0])
    },
    close() {
      closeHandle(handle)
    },
  }
}
