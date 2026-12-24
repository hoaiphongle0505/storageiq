import { describe, expect, it } from 'vitest'
import { buildRecord, RECORD_SIZE } from '../test/mft-fixtures'
import { isLinkTag, parseRecord, type MftRecord } from './mft-records'

const parse = (buf: Buffer): MftRecord => {
  const record = parseRecord(buf, 0, RECORD_SIZE)
  if (record === null) throw new Error('record did not parse')
  return record
}
const nameOf = (buf: Buffer, n: { nameOffset: number; nameLength: number }): string =>
  buf.toString('utf16le', n.nameOffset, n.nameOffset + n.nameLength * 2)

describe('parseRecord', () => {
  it('reads a file: name, parent, size, time', () => {
    const buf = buildRecord({
      sequence: 7,
      modifiedMs: 1_700_000_000_000,
      names: [{ parent: 5, parentSequence: 5, name: 'a.txt' }],
      data: { size: 234, resident: true },
    })
    const record = parse(buf)
    expect(record).toMatchObject({
      inUse: true,
      isDirectory: false,
      sequence: 7,
      base: 0,
      modifiedMs: 1_700_000_000_000,
      hasSize: true,
      size: 234,
      reparseTag: 0,
    })
    expect(record.names).toHaveLength(1)
    expect(record.names[0]).toMatchObject({ parent: 5, parentSequence: 5 })
    expect(nameOf(buf, record.names[0]!)).toBe('a.txt')
  })

  it('reads the real size of a non-resident stream and exposes its run list', () => {
    const record = parse(
      buildRecord({
        names: [{ parent: 5, name: 'big.bin' }],
        data: { size: 5_000_000_000, resident: false, runs: Buffer.from([0x11, 0x20, 0x30, 0]) },
      }),
    )
    expect(record.size).toBe(5_000_000_000)
    expect(record.dataRuns).not.toBeNull()
  })

  it('marks directories and reports no size for them', () => {
    const record = parse(buildRecord({ directory: true, names: [{ parent: 5, name: 'Users' }] }))
    expect(record.isDirectory).toBe(true)
    expect(record.hasSize).toBe(false)
  })

  it('ignores alternate data streams and later pieces of the main stream', () => {
    const record = parse(
      buildRecord({
        names: [{ parent: 5, name: 'a' }],
        data: { size: 10, resident: true },
        stream: { name: 'Zone.Identifier', size: 99 },
      }),
    )
    expect(record.size).toBe(10)
    const piece = parse(buildRecord({ base: 40, data: { size: 77, resident: false, startVcn: 5 } }))
    expect(piece.hasSize).toBe(false)
    expect(piece.base).toBe(40)
  })

  it('keeps one name per hard link and drops the DOS 8.3 name', () => {
    const buf = buildRecord({
      names: [
        { parent: 5, name: 'Program Files', namespace: 1 },
        { parent: 5, name: 'PROGRA~1', namespace: 2 },
        { parent: 9, name: 'link.txt', namespace: 0 },
        { parent: 5, name: 'both.txt', namespace: 3 },
      ],
    })
    expect(parse(buf).names.map((n) => nameOf(buf, n))).toEqual([
      'Program Files',
      'link.txt',
      'both.txt',
    ])
  })

  it('reads the reparse tag, and only symlinks and mount points are links', () => {
    expect(parse(buildRecord({ reparseTag: 0xa000000c })).reparseTag).toBe(0xa000000c)
    expect(isLinkTag(0xa000000c)).toBe(true)
    expect(isLinkTag(0xa0000003)).toBe(true)
    expect(isLinkTag(0x9000601a)).toBe(false) // cloud placeholder: a normal file
    expect(isLinkTag(0)).toBe(false)
  })

  it('reports an attribute list and an unused record', () => {
    expect(parse(buildRecord({ attributeList: true })).hasAttributeList).toBe(true)
    const unused = parse(buildRecord({ inUse: false, names: [{ parent: 5, name: 'gone' }] }))
    expect(unused.inUse).toBe(false)
    expect(unused.names).toEqual([])
  })

  it('undoes the fixups, so data after a sector end is read intact', () => {
    // The name sits across the 512-byte stride end when the attribute list pushes it there.
    const buf = buildRecord({
      names: [{ parent: 5, name: 'x'.repeat(200) }],
      data: { size: 1, resident: true },
    })
    const record = parse(buf)
    expect(nameOf(buf, record.names[0]!)).toBe('x'.repeat(200))
  })

  it('rejects a torn record, a wrong magic and a slot past the buffer', () => {
    const torn = buildRecord({ names: [{ parent: 5, name: 'a' }] })
    torn.writeUInt16LE(0xbeef, 1022) // second stride lost its check value
    expect(parseRecord(torn, 0, RECORD_SIZE)).toBeNull()
    const blank = Buffer.alloc(RECORD_SIZE)
    expect(parseRecord(blank, 0, RECORD_SIZE)).toBeNull()
    expect(parseRecord(buildRecord({}), RECORD_SIZE, RECORD_SIZE)).toBeNull()
  })

  it('rejects an attribute that runs past the record', () => {
    const buf = buildRecord({ names: [{ parent: 5, name: 'a' }] })
    buf.writeUInt32LE(5000, 56 + 4) // first attribute claims 5000 bytes
    expect(parseRecord(buf, 0, RECORD_SIZE)).toBeNull()
  })
})
