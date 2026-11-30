import type { SettingsService } from '../options/settings-service'
import { noArgs, settingChangeArgs } from './parse-args'
import type { IpcHandlerMap } from './register'

export type SettingsHandlers = Pick<IpcHandlerMap, 'settings:get' | 'settings:set'>

export function createSettingsHandlers(
  settings: Pick<SettingsService, 'get' | 'set'>,
): SettingsHandlers {
  return {
    'settings:get': { parseArgs: noArgs, handle: () => settings.get() },
    'settings:set': {
      parseArgs: settingChangeArgs,
      handle: (_event, change) => settings.set(change),
    },
  }
}
