import { describe, expect, it } from 'vitest'
import { en } from './i18n/en'
import { vi } from './i18n/vi'
import { KNOWN_IDS, KNOWN_NAMES, knownItem } from './known-items'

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
