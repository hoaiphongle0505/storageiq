import { parseRecord } from '../mft/mft-records'
import { createTableBuilder, type MftTable } from '../mft/mft-table'
import { FILETIME_EPOCH_OFFSET_MS } from '../win-find'

/** Builds NTFS file records to the on-disk layout, for the MFT tests. */

export const RECORD_SIZE = 1024
const TWO_POW_32 = 2 ** 32

export interface FixtureName {
  parent: number
  parentSequence?: number
  name: string
  /** 0 POSIX, 1 Win32, 2 DOS, 3 Win32 and DOS. Default 1. */
  namespace?: number
}

export interface FixtureRecord {
  inUse?: boolean
  directory?: boolean
  sequence?: number
  /** Record number of the base record: makes this an extension record. */
  base?: number
  modifiedMs?: number
  names?: FixtureName[]
  /** Unnamed `$DATA`: resident with this size, or non-resident (real size in the header). */
  data?: { size: number; resident: boolean; startVcn?: number; runs?: Buffer }
  /** A named `$DATA` stream (alternate stream) of this size, resident. */
  stream?: { name: string; size: number }
  reparseTag?: number
  attributeList?: boolean
}

function u32(value: number): Buffer {
  const b = Buffer.alloc(4)
  b.writeUInt32LE(value)
  return b
}
function u64(value: number): Buffer {
  const b = Buffer.alloc(8)
  b.writeUInt32LE(value % TWO_POW_32)
  b.writeUInt32LE(Math.floor(value / TWO_POW_32), 4)
  return b
}
const pad8 = (buf: Buffer): Buffer => Buffer.concat([buf, Buffer.alloc((8 - (buf.length % 8)) % 8)])

export function filetime(ms: number): Buffer {
  return u64((ms + FILETIME_EPOCH_OFFSET_MS) * 10_000)
}

function residentAttribute(type: number, content: Buffer, name = ''): Buffer {
  const nameBytes = pad8(Buffer.from(name, 'utf16le'))
  const head = Buffer.alloc(24)
  head.writeUInt32LE(type, 0)
  head.writeUInt8(name.length, 9)
  head.writeUInt16LE(24, 10) // name offset
  head.writeUInt32LE(content.length, 16)
  head.writeUInt16LE(24 + nameBytes.length, 20) // content offset
  const out = pad8(Buffer.concat([head, nameBytes, content]))
  out.writeUInt32LE(out.length, 4)
  return out
}

function nonResidentData(size: number, startVcn: number, runs: Buffer): Buffer {
  const head = Buffer.alloc(64)
  head.writeUInt32LE(0x80, 0)
  head.writeUInt8(1, 8)
  head.writeUInt8(0, 9)
  head.writeUInt16LE(64, 10)
  head.writeBigUInt64LE(BigInt(startVcn), 16)
  head.writeUInt16LE(64, 32) // run list offset
  head.writeBigUInt64LE(BigInt(size), 40) // allocated
  head.writeBigUInt64LE(BigInt(size), 48) // real size
  head.writeBigUInt64LE(BigInt(size), 56) // initialised
  const out = pad8(Buffer.concat([head, runs]))
  out.writeUInt32LE(out.length, 4)
  return out
}

function fileNameContent(n: FixtureName): Buffer {
  const head = Buffer.alloc(66)
  const ref = u64(n.parent)
  ref.copy(head, 0, 0, 6)
  head.writeUInt16LE(n.parentSequence ?? 1, 6)
  head.writeUInt8(n.name.length, 64)
  head.writeUInt8(n.namespace ?? 1, 65)
  return Buffer.concat([head, Buffer.from(n.name, 'utf16le')])
}

/**
 * One record, `RECORD_SIZE` bytes, with the update-sequence protection applied the way NTFS
 * writes it (the last two bytes of each 512-byte stride hold `check`).
 */
export function buildRecord(spec: FixtureRecord, check = 0x1234): Buffer {
  const attributes: Buffer[] = []
  const si = Buffer.alloc(48)
  filetime(spec.modifiedMs ?? 0).copy(si, 8)
  attributes.push(residentAttribute(0x10, si))
  if (spec.attributeList) attributes.push(residentAttribute(0x20, Buffer.alloc(32)))
  for (const name of spec.names ?? [])
    attributes.push(residentAttribute(0x30, fileNameContent(name)))
  if (spec.data !== undefined) {
    attributes.push(
      spec.data.resident
        ? residentAttribute(0x80, Buffer.alloc(spec.data.size))
        : nonResidentData(
            spec.data.size,
            spec.data.startVcn ?? 0,
            spec.data.runs ?? Buffer.from([0]),
          ),
    )
  }
  if (spec.stream !== undefined) {
    attributes.push(residentAttribute(0x80, Buffer.alloc(spec.stream.size), spec.stream.name))
  }
  if (spec.reparseTag !== undefined) attributes.push(residentAttribute(0xc0, u32(spec.reparseTag)))

  const record = Buffer.alloc(RECORD_SIZE)
  record.write('FILE', 0, 'latin1')
  record.writeUInt16LE(48, 4) // update sequence array offset
  record.writeUInt16LE(3, 6) // check value plus two strides
  record.writeUInt16LE(spec.sequence ?? 1, 16)
  record.writeUInt16LE(56, 20) // first attribute
  record.writeUInt16LE((spec.inUse === false ? 0 : 1) | (spec.directory ? 2 : 0), 22)
  const base = u64(spec.base ?? 0)
  base.copy(record, 32, 0, 6)
  let at = 56
  for (const attribute of [...attributes, u32(0xffffffff), u32(0)]) {
    attribute.copy(record, at)
    at += attribute.length
  }
  record.writeUInt32LE(at, 24) // used size
  record.writeUInt32LE(RECORD_SIZE, 28)
  // Protection: stash the real last two bytes of each stride in the array, put `check` there.
  record.writeUInt16LE(check, 48)
  for (let i = 1; i <= 2; i += 1) {
    const last = i * 512 - 2
    record.writeUInt16LE(record.readUInt16LE(last), 48 + i * 2)
    record.writeUInt16LE(check, last)
  }
  return record
}

/** A run list entry: `length` clusters at absolute `lcn` (delta from `previousLcn`). */
export function run(length: number, lcn: number, previousLcn = 0): Buffer {
  const delta = lcn - previousLcn
  const lengthBytes = Buffer.alloc(8)
  lengthBytes.writeBigUInt64LE(BigInt(length))
  let lengthSize = 8
  while (lengthSize > 1 && lengthBytes[lengthSize - 1] === 0) lengthSize -= 1
  const deltaBytes = Buffer.alloc(8)
  deltaBytes.writeBigInt64LE(BigInt(delta))
  let deltaSize = 8
  const negative = delta < 0
  while (
    deltaSize > 1 &&
    deltaBytes[deltaSize - 1] === (negative ? 0xff : 0) &&
    ((deltaBytes[deltaSize - 2] ?? 0) & 0x80) === (negative ? 0x80 : 0)
  ) {
    deltaSize -= 1
  }
  return Buffer.concat([
    Buffer.from([(deltaSize << 4) | lengthSize]),
    lengthBytes.subarray(0, lengthSize),
    deltaBytes.subarray(0, deltaSize),
  ])
}

/** The table the file table reader would make from these records, keyed by record number. */
export function tableOf(slots: Record<number, FixtureRecord>, recordCount = 64): MftTable {
  const builder = createTableBuilder(recordCount)
  for (let index = 0; index < recordCount; index += 1) {
    const spec = slots[index]
    if (spec === undefined) continue
    const buf = buildRecord(spec)
    const record = parseRecord(buf, 0, RECORD_SIZE)
    if (record === null) builder.reject()
    else builder.add(index, buf, record)
  }
  return builder.finish()
}
