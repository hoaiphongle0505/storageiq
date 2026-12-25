import { createHash } from 'node:crypto'
import { mkdtemp, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import path from 'node:path'
import { describe, expect, it } from 'vitest'
import { createDuplicateIo, isLocalAttributes } from './duplicate-io'

const sha = (data: Buffer | string) => createHash('sha256').update(data).digest('hex')
const signal = () => new AbortController().signal

describe('isLocalAttributes', () => {
  it('accepts a plain file and refuses folders, links, offline and cloud placeholders', () => {
    expect(isLocalAttributes(0x20)).toBe(true) // archive
    expect(isLocalAttributes(0x80)).toBe(true) // normal
    expect(isLocalAttributes(0x10)).toBe(false) // directory
    expect(isLocalAttributes(0x400)).toBe(false) // reparse point
    expect(isLocalAttributes(0x1000)).toBe(false) // offline
    expect(isLocalAttributes(0x40000)).toBe(false) // recall on open
    expect(isLocalAttributes(0x400000)).toBe(false) // recall on data access (OneDrive)
    expect(isLocalAttributes(0x20 | 0x400000)).toBe(false)
    expect(isLocalAttributes(0xffffffff)).toBe(false) // GetFileAttributesW failed
  })
})

describe('the duplicate finder on a real disk (files this test makes in a new temp folder)', () => {
  it('hashes the whole file or its first bytes, and reads attributes of a real file', async () => {
    // A fresh folder in the temp folder; the test writes two small files there and nothing else.
    const dir = await mkdtemp(path.join(tmpdir(), 'storageiq-dup-'))
    const big = Buffer.alloc(3 * 1024 * 1024 + 17, 7)
    big[big.length - 1] = 9
    const file = path.join(dir, 'big.bin')
    await writeFile(file, big)
    const note = path.join(dir, 'note.txt')
    await writeFile(note, 'abc')

    const io = createDuplicateIo()
    expect(await io.hash(file, Infinity, signal())).toBe(sha(big))
    expect(await io.hash(file, 100, signal())).toBe(sha(big.subarray(0, 100)))
    expect(await io.hash(note, Infinity, signal())).toBe(
      'ba7816bf8f01cfea414140de5dae2223b00361a396177a9cb410ff61f20015ad',
    )
    expect(await io.hash(path.join(dir, 'missing.bin'), Infinity, signal())).toBeNull()

    const stopped = new AbortController()
    stopped.abort()
    expect(await io.hash(file, Infinity, stopped.signal)).toBeNull()

    expect(await io.isLocal(file)).toBe(true)
    expect(await io.isLocal(dir)).toBe(false) // a folder
    expect(await io.isLocal(path.join(dir, 'missing.bin'))).toBe(false)
  })
})
