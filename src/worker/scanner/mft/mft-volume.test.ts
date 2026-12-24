import { describe, expect, it } from 'vitest'
import { TreeStore } from '../tree-store'
import { buildRecord, RECORD_SIZE, run, type FixtureRecord } from '../test/mft-fixtures'
import { emitMftTree } from './mft-tree'
import { MftUnavailableError } from './mft-errors'
import { parseRunList, parseVolumeData, readMftTable, type VolumeReader } from './mft-volume'

const CLUSTER = 4096
const RECORDS = 64
const FIRST_LCN = 4
const SECOND_LCN = 100

function volumeDataBuffer(over: Partial<Record<'record' | 'cluster', number>> = {}): Buffer {
  const buf = Buffer.alloc(96)
  buf.writeUInt32LE(512, 40)
  buf.writeUInt32LE(over.cluster ?? CLUSTER, 44)
  buf.writeUInt32LE(over.record ?? RECORD_SIZE, 48)
  buf.writeBigUInt64LE(BigInt(RECORDS * RECORD_SIZE), 56)
  buf.writeBigUInt64LE(BigInt(FIRST_LCN), 64)
  return buf
}

/** A volume image: the table lies in two extents (records 0-31 and 32-63). */
function fakeVolume(
  slots: Record<number, FixtureRecord>,
  options: { geometry?: Buffer; counter?: { reads: number } } = {},
): VolumeReader {
  const image = Buffer.alloc(1024 * 1024)
  const half = (RECORDS / 2) * RECORD_SIZE
  const runs = Buffer.concat([
    run(half / CLUSTER, FIRST_LCN),
    run(half / CLUSTER, SECOND_LCN, FIRST_LCN),
    Buffer.from([0]),
  ])
  slots[0] = {
    data: { size: RECORDS * RECORD_SIZE, resident: false, runs },
    names: [{ parent: 5, name: '$MFT' }],
  }
  for (let index = 0; index < RECORDS; index += 1) {
    const spec = slots[index]
    if (spec === undefined) continue
    const base =
      (index < RECORDS / 2 ? FIRST_LCN * CLUSTER : SECOND_LCN * CLUSTER - half) +
      index * RECORD_SIZE
    buildRecord(spec).copy(image, base)
  }
  return {
    volumeData: () => options.geometry ?? volumeDataBuffer(),
    read(offset, length) {
      if (options.counter !== undefined) options.counter.reads += 1
      return Buffer.from(image.subarray(offset, offset + length))
    },
    close() {},
  }
}

const root: FixtureRecord = {
  directory: true,
  sequence: 5,
  names: [{ parent: 5, parentSequence: 5, name: '.' }],
}

describe('parseRunList', () => {
  it('decodes absolute extents from relative offsets, including a negative one', () => {
    const runs = Buffer.concat([
      run(8, 1000),
      run(300, 500, 1000),
      run(1, 70_000, 500),
      Buffer.from([0]),
    ])
    expect(parseRunList(runs, 0, runs.length)).toEqual([
      { lcn: 1000, clusters: 8 },
      { lcn: 500, clusters: 300 },
      { lcn: 70_000, clusters: 1 },
    ])
  })

  it('refuses a sparse run and a cut-short list', () => {
    expect(() => parseRunList(Buffer.from([0x01, 0x08, 0]), 0, 3)).toThrow(MftUnavailableError)
    expect(() => parseRunList(Buffer.from([0x21, 0x08]), 0, 2)).toThrow(MftUnavailableError)
  })
})

describe('parseVolumeData', () => {
  it('reads geometry and where the table starts', () => {
    expect(parseVolumeData(volumeDataBuffer())).toEqual({
      bytesPerSector: 512,
      bytesPerCluster: CLUSTER,
      bytesPerRecord: RECORD_SIZE,
      mftValidLength: RECORDS * RECORD_SIZE,
      mftStartLcn: FIRST_LCN,
    })
  })
})

describe('readMftTable', () => {
  it('reads a table that lies in two extents into a tree', () => {
    const reader = fakeVolume({
      5: root,
      30: { directory: true, names: [{ parent: 5, parentSequence: 5, name: 'Users' }] },
      40: { names: [{ parent: 30, name: 'a.txt' }], data: { size: 100, resident: true } },
      63: {
        names: [{ parent: 5, parentSequence: 5, name: 'last.bin' }],
        data: { size: 9, resident: true },
      },
    })
    const table = readMftTable(reader, () => false)
    expect(table).not.toBeNull()
    const tree = new TreeStore('C:\\', 4096)
    emitMftTree(table!, 0, tree, new AbortController().signal)
    expect(tree.totals()).toMatchObject({ files: 2, folders: 1, bytes: 109 })
  })

  it('returns null when aborted, before reading the table', () => {
    const counter = { reads: 0 }
    const reader = fakeVolume({ 5: root }, { counter })
    expect(readMftTable(reader, () => true)).toBeNull()
    expect(counter.reads).toBe(1) // only record 0
  })

  it('refuses a table without a root folder', () => {
    expect(() => readMftTable(fakeVolume({}), () => false)).toThrow(/root folder/)
  })

  it('refuses geometry it does not handle', () => {
    const geometry = volumeDataBuffer({ record: 8192 })
    expect(() => readMftTable(fakeVolume({ 5: root }, { geometry }), () => false)).toThrow(
      MftUnavailableError,
    )
  })
})
