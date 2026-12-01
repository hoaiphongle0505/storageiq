import { describe, expect, it, vi } from 'vitest'
import { DEFAULT_SETTINGS } from '@shared/app-settings'
import { createAppSettingsStore } from './app-settings-store'

function setup(files: Record<string, string> = {}, failWrite = false) {
  const log = vi.fn()
  const calls: string[] = []
  const store = createAppSettingsStore({
    filePath: 'u/settings.json',
    readFile: async (file) => {
      const text = files[file]
      if (text === undefined) throw new Error('ENOENT')
      return text
    },
    writeFile: async (file, text) => {
      calls.push(`write ${file}`)
      if (failWrite) throw new Error('disk full')
      files[file] = text
    },
    rename: async (from, to) => {
      calls.push(`rename ${from} ${to}`)
      files[to] = files[from] ?? ''
      delete files[from]
    },
    log,
  })
  return { store, files, calls, log }
}

describe('app settings store', () => {
  it('gives the defaults when there is no file', async () => {
    expect(await setup().store.read()).toEqual(DEFAULT_SETTINGS)
  })

  it.each(['{nope', '', 'null', '[]', '5'])(
    'a corrupt or unusable file (%j) gives the defaults',
    async (text) => {
      expect(await setup({ 'u/settings.json': text }).store.read()).toEqual(DEFAULT_SETTINGS)
    },
  )

  it('reads a 1.0 file that only has autoUpdate', async () => {
    const { store } = setup({ 'u/settings.json': '{"autoUpdate":false}' })
    expect(await store.read()).toEqual({ ...DEFAULT_SETTINGS, autoUpdate: false })
  })

  it('a wrong value falls back for that key only', async () => {
    const { store } = setup({
      'u/settings.json': '{"autoUpdate":false,"theme":"neon","density":"touch"}',
    })
    expect(await store.read()).toEqual({ ...DEFAULT_SETTINGS, autoUpdate: false, density: 'touch' })
  })

  it('round-trips the whole object through a temp file and a rename', async () => {
    const { store, calls, files } = setup()
    const next = {
      autoUpdate: false,
      language: 'vi',
      theme: 'dark',
      density: 'compact',
      tooltips: false,
      tooltipNames: false,
      tooltipDetails: true,
      ribbonCollapsed: true,
    } as const
    expect(await store.write(next)).toBe(true)
    expect(calls).toEqual([
      'write u/settings.json.tmp',
      'rename u/settings.json.tmp u/settings.json',
    ])
    expect(JSON.parse(files['u/settings.json'] ?? '')).toEqual(next)
    expect(files['u/settings.json.tmp']).toBeUndefined()
    expect(await store.read()).toEqual(next)
  })

  it('a failed write is logged, answers false and leaves the old file', async () => {
    const { store, log } = setup({ 'u/settings.json': '{"theme":"dark"}' }, true)
    expect(await store.write(DEFAULT_SETTINGS)).toBe(false)
    expect(log).toHaveBeenCalled()
    expect((await store.read()).theme).toBe('dark')
  })
})
