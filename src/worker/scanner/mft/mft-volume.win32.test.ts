import { mkdtempSync, rmSync, writeFileSync } from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import { afterAll, describe, expect, it } from 'vitest'
import { MftUnavailableError } from './mft-errors'
import { fileSystemName, openVolumeReader } from './mft-volume'

/** The koffi bindings against the real Win32 calls that need no administrator rights. */
const maybe = process.platform === 'win32' ? describe : describe.skip
const dir = mkdtempSync(path.join(os.tmpdir(), 'siq-mft-'))
afterAll(() => rmSync(dir, { recursive: true, force: true }))

maybe('Win32 volume reader', () => {
  it('reads exact byte ranges of a file through ReadFile', async () => {
    const file = path.join(dir, 'data.bin')
    const content = Buffer.alloc(8192)
    for (let i = 0; i < content.length; i += 1) content[i] = i % 251
    writeFileSync(file, content)
    const reader = await openVolumeReader(file)
    try {
      expect(reader.read(0, 4096).equals(content.subarray(0, 4096))).toBe(true)
      expect(reader.read(4096, 512).equals(content.subarray(4096, 4608))).toBe(true)
      expect(reader.read(8000, 4096).length).toBe(192) // a short read at the end
    } finally {
      reader.close()
    }
  })

  it('says why a path cannot be opened', async () => {
    await expect(openVolumeReader(path.join(dir, 'missing.bin'))).rejects.toThrow(
      MftUnavailableError,
    )
  })

  it('reads the file system name of a drive', async () => {
    const root = path.parse(os.tmpdir()).root
    expect(await fileSystemName(root)).toMatch(/^[A-Za-z0-9]+$/)
  })
})
