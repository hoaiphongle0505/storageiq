import { describe, expect, it } from 'vitest'
import { en } from './i18n/en'
import { vi } from './i18n/vi'
import { cleanupItem, KNOWN_IDS, KNOWN_NAMES, knownItem } from './known-items'

describe('knownItem', () => {
  it('matches a name case-insensitively and by kind', () => {
    expect(knownItem('WINSXS', 'folder')).toEqual({ id: 'winSxS', safety: 'careful' })
    expect(knownItem('hiberfil.sys', 'file')).toEqual({ id: 'hiberfil', safety: 'careful' })
    expect(knownItem('$Windows.~WS', 'folder')?.id).toBe('upgradeTemp')
  })
  it('does not match another kind, a path, an ambiguous name or an empty name', () => {
    expect(knownItem('hiberfil.sys', 'folder')).toBeUndefined()
    expect(knownItem(String.raw`C:\Windows\WinSxS`, 'folder')).toBeUndefined()
    expect(knownItem('Temp', 'folder')).toBeUndefined()
    expect(knownItem('', 'folder')).toBeUndefined()
  })
  it('lists every name once', () => {
    const lower = KNOWN_NAMES.map((name) => name.toLowerCase())
    expect(new Set(lower).size).toBe(lower.length)
  })
  it('has text for every item in both languages', () => {
    for (const messages of [en, vi]) {
      expect(Object.keys(messages.known.items).sort()).toEqual([...KNOWN_IDS].sort())
      for (const id of KNOWN_IDS) {
        expect(messages.known.items[id].what.length).toBeGreaterThan(10)
        expect(messages.known.items[id].advice.length).toBeGreaterThan(5)
      }
    }
  })
})

describe('cleanupItem', () => {
  const none = () => []
  const at = (name: string, path: string, siblings: string[] = []) =>
    cleanupItem(
      name,
      () => path,
      () => siblings,
    )

  it('matches a cache or temp folder by where it sits, not by its name alone', () => {
    expect(at('Temp', String.raw`C:\Users\Ann\AppData\Local\Temp`)).toEqual({
      id: 'userTemp',
      safety: 'safe',
    })
    expect(at('TEMP', String.raw`C:\Windows\Temp`)?.id).toBe('windowsTemp')
    expect(
      at('Cache', String.raw`C:\Users\A\AppData\Local\Google\Chrome\User Data\Profile 2\Cache`)?.id,
    ).toBe('browserCache')
    expect(at('Download', String.raw`C:\Windows\SoftwareDistribution\Download`)).toEqual({
      id: 'windowsUpdateDownload',
      safety: 'careful',
    })
    expect(at('CachedData', String.raw`C:\Users\A\AppData\Roaming\Code\CachedData`)?.id).toBe(
      'vscodeCache',
    )
    expect(
      at('GPUCache', String.raw`C:\Users\A\AppData\Local\Microsoft\Edge\User Data\Default\GPUCache`)
        ?.id,
    ).toBe('browserCache')
    expect(
      at('cache2', String.raw`C:\Users\A\AppData\Local\Mozilla\Firefox\Profiles\x.default\cache2`)
        ?.id,
    ).toBe('browserCache')
    // The same names anywhere else are ordinary folders.
    expect(at('Temp', String.raw`D:\Work\Temp`)).toBeUndefined()
    expect(at('Cache', String.raw`D:\Work\Cache`)).toBeUndefined()
    expect(at('Download', String.raw`D:\Download`)).toBeUndefined()
  })

  it('matches a build folder only beside its project file', () => {
    expect(at('bin', String.raw`D:\App\bin`, ['App.csproj', 'Program.cs'])?.id).toBe('dotnetBuild')
    expect(at('OBJ', String.raw`D:\App\obj`, ['App.fsproj'])?.id).toBe('dotnetBuild')
    expect(at('target', String.raw`D:\crate\target`, ['Cargo.toml'])?.id).toBe('cargoTarget')
    expect(at('bin', String.raw`D:\Tools\bin`, ['tool.exe'])).toBeUndefined()
    expect(at('target', String.raw`D:\Goals\target`, ['notes.txt'])).toBeUndefined()
  })

  it('takes the safe name marks and the two upgrade leftovers, and never keep or plain marks', () => {
    expect(cleanupItem('node_modules', () => '', none)?.id).toBe('nodeModules')
    expect(cleanupItem('__pycache__', () => '', none)?.id).toBe('pycache')
    expect(cleanupItem('Windows.old', () => '', none)?.safety).toBe('careful')
    expect(cleanupItem('$Windows.~BT', () => '', none)?.id).toBe('upgradeTemp')
    for (const name of ['AppData', 'WinSxS', '.git', 'DriverStore', 'SoftwareDistribution']) {
      expect(cleanupItem(name, () => '', none)).toBeUndefined()
    }
  })

  it('does not ask for the path or the siblings of a name no rule fits', () => {
    const boom = () => {
      throw new Error('asked')
    }
    expect(cleanupItem('Photos', boom, boom)).toBeUndefined()
  })
})
