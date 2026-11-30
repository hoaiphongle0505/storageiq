import { type AppSettings, DEFAULT_SETTINGS, parseSettings } from '@shared/app-settings'

export interface AppSettingsStoreDeps {
  filePath: string
  readFile(file: string): Promise<string>
  writeFile(file: string, text: string): Promise<void>
  rename(from: string, to: string): Promise<void>
  log(message: string, error?: unknown): void
}

export interface AppSettingsStore {
  /** The saved settings; any missing, corrupt or unusable key takes its default. */
  read(): Promise<AppSettings>
  /** Atomic write of the whole object (temp file, then rename). False (and logged) on failure. */
  write(settings: AppSettings): Promise<boolean>
}

/** StorageIQ's own small settings file in `userData` (the Windows options live in the registry). */
export function createAppSettingsStore(deps: AppSettingsStoreDeps): AppSettingsStore {
  return {
    async read() {
      try {
        return parseSettings(JSON.parse(await deps.readFile(deps.filePath)))
      } catch {
        return { ...DEFAULT_SETTINGS }
      }
    },
    async write(settings) {
      const temp = `${deps.filePath}.tmp`
      try {
        await deps.writeFile(temp, JSON.stringify(settings))
        await deps.rename(temp, deps.filePath)
        return true
      } catch (error) {
        deps.log('Could not save the settings', error)
        return false
      }
    },
  }
}
