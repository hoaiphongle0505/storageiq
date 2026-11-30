import type { IpcMainInvokeEvent } from 'electron'
import { describe, expect, it, vi } from 'vitest'
import { DEFAULT_SETTINGS } from '@shared/app-settings'
import { InvalidIpcArgumentsError } from './parse-args'
import { createSettingsHandlers } from './settings-handlers'

const event = {} as IpcMainInvokeEvent

describe('settings handlers', () => {
  const set = vi.fn(async () => ({ ...DEFAULT_SETTINGS, theme: 'dark' as const }))
  const handlers = createSettingsHandlers({ get: () => DEFAULT_SETTINGS, set })

  it('settings:get takes no arguments and returns the object', async () => {
    await expect(Promise.resolve(handlers['settings:get'].handle(event))).resolves.toEqual(
      DEFAULT_SETTINGS,
    )
    expect(() => handlers['settings:get'].parseArgs([1])).toThrow(InvalidIpcArgumentsError)
  })

  it('settings:set validates key and value in main', async () => {
    const [change] = await Promise.resolve(
      handlers['settings:set'].parseArgs([{ key: 'theme', value: 'dark' }]),
    )
    await handlers['settings:set'].handle(event, change)
    expect(set).toHaveBeenCalledWith({ key: 'theme', value: 'dark' })
    for (const bad of [
      [],
      [{ key: 'theme', value: 'x' }],
      [{ key: 'nope', value: 1 }],
      ['theme', 'dark'],
      [{ key: 'theme', value: 'dark' }, 1],
    ]) {
      expect(() => handlers['settings:set'].parseArgs(bad)).toThrow(InvalidIpcArgumentsError)
    }
  })
})
