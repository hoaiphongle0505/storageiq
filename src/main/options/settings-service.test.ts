import { describe, expect, it, vi } from 'vitest'
import { type AppSettings, DEFAULT_SETTINGS } from '@shared/app-settings'
import type { AppSettingsStore } from './app-settings-store'
import { createSettingsService } from './settings-service'

function setup(saved: AppSettings = DEFAULT_SETTINGS, writeOk = true) {
  const writes: AppSettings[] = []
  const store: AppSettingsStore = {
    read: async () => saved,
    write: async (settings) => {
      writes.push(settings)
      return writeOk
    },
  }
  const apply = vi.fn()
  const log = vi.fn()
  return { service: createSettingsService({ store, apply, log }), writes, apply, log }
}

describe('settings service', () => {
  it('loads once and answers from memory', async () => {
    const { service } = setup({ ...DEFAULT_SETTINGS, theme: 'dark' })
    expect(await service.load()).toMatchObject({ theme: 'dark' })
    expect(service.get().theme).toBe('dark')
  })

  it('saves the whole object, applies it and returns it', async () => {
    const { service, writes, apply } = setup()
    await service.load()
    const next = await service.set({ key: 'language', value: 'vi' })
    expect(next).toEqual({ ...DEFAULT_SETTINGS, language: 'vi' })
    expect(writes).toEqual([next])
    expect(apply).toHaveBeenCalledWith(next, DEFAULT_SETTINGS)
    expect(service.get()).toEqual(next)
  })

  it('a failed save keeps the previous settings and does not apply', async () => {
    const { service, apply } = setup(DEFAULT_SETTINGS, false)
    await service.load()
    expect(await service.set({ key: 'theme', value: 'dark' })).toEqual(DEFAULT_SETTINGS)
    expect(service.get().theme).toBe('system')
    expect(apply).not.toHaveBeenCalled()
  })

  it('an apply that throws is logged and the change stays saved', async () => {
    const { service, apply, log } = setup()
    apply.mockImplementation(() => {
      throw new Error('boom')
    })
    await service.load()
    expect((await service.set({ key: 'density', value: 'touch' })).density).toBe('touch')
    expect(log).toHaveBeenCalled()
  })

  it('applies changes one at a time, in order', async () => {
    const { service, writes } = setup()
    await service.load()
    await Promise.all([
      service.set({ key: 'theme', value: 'dark' }),
      service.set({ key: 'density', value: 'compact' }),
    ])
    expect(writes.at(-1)).toEqual({ ...DEFAULT_SETTINGS, theme: 'dark', density: 'compact' })
  })
})
