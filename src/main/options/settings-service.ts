import { type AppSettings, DEFAULT_SETTINGS, type SettingChange } from '@shared/app-settings'
import type { AppSettingsStore } from './app-settings-store'

export interface SettingsServiceDeps {
  store: AppSettingsStore
  log(message: string, error?: unknown): void
  /** Main-side effects of a saved change (theme, language, ...); runs after the save succeeded. */
  apply?(next: AppSettings, previous: AppSettings): void
}

export interface SettingsService {
  load(): Promise<AppSettings>
  get(): AppSettings
  /** Saves one change; resolves with what is now in effect (unchanged when the save failed). */
  set(change: SettingChange): Promise<AppSettings>
}

export function createSettingsService(deps: SettingsServiceDeps): SettingsService {
  let current: AppSettings = DEFAULT_SETTINGS
  /** Changes run one at a time, in call order, so two quick clicks never overwrite each other. */
  let queue: Promise<unknown> = Promise.resolve()
  return {
    async load() {
      current = await deps.store.read()
      return current
    },
    get: () => current,
    set(change) {
      const run = queue.then(async () => {
        const next = { ...current, [change.key]: change.value } as AppSettings
        if (!(await deps.store.write(next))) return current
        const previous = current
        current = next
        try {
          deps.apply?.(next, previous)
        } catch (error) {
          deps.log('Could not apply a setting', error)
        }
        return current
      })
      queue = run.catch(() => undefined)
      return run
    },
  }
}
