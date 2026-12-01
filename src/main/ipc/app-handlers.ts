import type { BrowserWindow, OpenDialogOptions, OpenDialogReturnValue } from 'electron'
import { mainMessages } from '../i18n'
import { hasPrereleaseTag } from '../updater/updater'
import { noArgs } from './parse-args'
import type { IpcHandlerMap } from './register'

export interface AppHandlerDeps {
  app: { getName(): string; getVersion(): string; quit(): void }
  dialog: {
    showOpenDialog(
      window: BrowserWindow,
      options: OpenDialogOptions,
    ): Promise<OpenDialogReturnValue>
  }
  getMainWindow(): BrowserWindow | null
  runtime: {
    platform: string
    arch: string
    electronVersion: string
    chromeVersion: string
    store: boolean
  }
  installUpdate(): void
}

export type AppHandlers = Pick<
  IpcHandlerMap,
  'app:get-info' | 'app:quit' | 'dialog:select-folder' | 'update:install'
>

export function createAppHandlers(deps: AppHandlerDeps): AppHandlers {
  return {
    'app:get-info': {
      parseArgs: noArgs,
      handle: () => ({
        name: deps.app.getName(),
        version: deps.app.getVersion(),
        ...deps.runtime,
        channel: hasPrereleaseTag(deps.app.getVersion()) ? 'Beta' : 'Stable',
      }),
    },

    'app:quit': {
      parseArgs: noArgs,
      handle: () => {
        deps.app.quit()
      },
    },

    'update:install': {
      parseArgs: noArgs,
      handle: () => deps.installUpdate(),
    },

    'dialog:select-folder': {
      parseArgs: noArgs,
      handle: async () => {
        const window = deps.getMainWindow()
        if (!window) {
          return { canceled: true }
        }
        const result = await deps.dialog.showOpenDialog(window, {
          title: mainMessages().main.chooseFolder,
          properties: ['openDirectory', 'dontAddToRecent'],
        })
        const [folder] = result.filePaths
        if (result.canceled || folder === undefined) {
          return { canceled: true }
        }
        return { canceled: false, path: folder }
      },
    },
  }
}
