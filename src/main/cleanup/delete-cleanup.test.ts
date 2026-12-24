import { realpath as realpathCallback } from 'node:fs'
import { chmod, mkdir, mkdtemp, readdir, rm, stat, symlink, writeFile } from 'node:fs/promises'
import os from 'node:os'
import path from 'node:path'
import { promisify } from 'node:util'
import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import { deleteCleanupFolder } from './delete-cleanup'

// The temp folder can be an 8.3 short path (CI); the scanner reports long names, so test with one.
const realpath = promisify(realpathCallback.native)

let root: string
beforeEach(async () => {
  root = await realpath(await mkdtemp(path.join(os.tmpdir(), 'siq-cleanup-')))
})
afterEach(async () => {
  await rm(root, { recursive: true, force: true })
})

async function tree(base: string, files: string[]): Promise<void> {
  for (const file of files) {
    const full = path.join(base, file)
    await mkdir(path.dirname(full), { recursive: true })
    await writeFile(full, 'x')
  }
}
const exists = (target: string) =>
  stat(target).then(
    () => true,
    () => false,
  )

describe('deleteCleanupFolder', () => {
  it('removes a whole name-matched folder, read-only files and nested folders included', async () => {
    const modules = path.join(root, 'web', 'node_modules')
    await tree(modules, ['a/index.js', 'a/lib/deep/b.js', 'c.js'])
    await chmod(path.join(modules, 'c.js'), 0o444)
    const outcome = await deleteCleanupFolder(modules)
    expect(outcome).toEqual({ kind: 'deleted', skipped: 0, contentsOnly: false })
    expect(await exists(modules)).toBe(false)
    expect(await exists(path.join(root, 'web'))).toBe(true)
  })

  it('keeps the folder of a path-matched item and removes only what is in it', async () => {
    const temp = path.join(root, 'Users', 'Ann', 'AppData', 'Local', 'Temp')
    await tree(temp, ['one.tmp', 'sub/two.tmp'])
    const outcome = await deleteCleanupFolder(temp)
    expect(outcome).toEqual({ kind: 'deleted', skipped: 0, contentsOnly: true })
    expect(await readdir(temp)).toEqual([])
  })

  it('removes bin beside a project file but refuses a plain bin', async () => {
    await tree(path.join(root, 'app'), ['app.csproj', 'bin/x.dll'])
    await tree(path.join(root, 'tools'), ['bin/y.exe'])
    expect((await deleteCleanupFolder(path.join(root, 'app', 'bin'))).kind).toBe('deleted')
    expect(await deleteCleanupFolder(path.join(root, 'tools', 'bin'))).toEqual({ kind: 'refused' })
    expect(await exists(path.join(root, 'tools', 'bin', 'y.exe'))).toBe(true)
  })

  it.each(['docs', 'Windows.old', '$Recycle.Bin', 'Users'])('refuses %s', async (name) => {
    const folder = path.join(root, name)
    await tree(folder, ['keep.txt'])
    expect(await deleteCleanupFolder(folder)).toEqual({ kind: 'refused' })
    expect(await exists(path.join(folder, 'keep.txt'))).toBe(true)
  })

  it('refuses a link that is named like a safe item and leaves its target alone', async () => {
    const real = path.join(root, 'real')
    await tree(real, ['precious.txt'])
    const link = path.join(root, 'proj', 'node_modules')
    await mkdir(path.dirname(link), { recursive: true })
    await symlink(real, link, 'junction')
    expect(await deleteCleanupFolder(link)).toEqual({ kind: 'refused' })
    expect(await exists(path.join(real, 'precious.txt'))).toBe(true)
  })

  it('refuses a path that reaches a safe folder through a link', async () => {
    const real = path.join(root, 'real')
    await tree(path.join(real, 'node_modules'), ['a.js'])
    const via = path.join(root, 'via')
    await symlink(real, via, 'junction')
    expect(await deleteCleanupFolder(path.join(via, 'node_modules'))).toEqual({ kind: 'refused' })
    expect(await exists(path.join(real, 'node_modules', 'a.js'))).toBe(true)
  })

  it('reports a missing folder as gone and refuses a drive root', async () => {
    expect(await deleteCleanupFolder(path.join(root, 'node_modules'))).toEqual({ kind: 'gone' })
    expect(await deleteCleanupFolder('C:\\')).toEqual({ kind: 'refused' })
  })
})
