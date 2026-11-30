import { describe, expect, it } from 'vitest'
import { en, plural } from './en'
import { LANGUAGES, messagesFor, resolveLanguage } from './index'

describe('resolveLanguage', () => {
  it.each([
    ['system', 'vi-VN', 'vi'],
    ['system', 'vi', 'vi'],
    ['system', 'VI-vn', 'vi'],
    ['system', 'en-US', 'en'],
    ['system', 'fr-FR', 'en'],
    ['system', '', 'en'],
    ['vi', 'en-US', 'vi'],
    ['en', 'vi-VN', 'en'],
  ] as const)('%s with system locale %j gives %s', (setting, locale, expected) => {
    expect(resolveLanguage(setting, locale)).toBe(expected)
  })
})

describe('plural', () => {
  it('uses the one form only for exactly 1', () => {
    expect(plural(1, 'row', 'rows')).toBe('row')
    expect(plural(0, 'row', 'rows')).toBe('rows')
    expect(plural(2, 'row', 'rows')).toBe('rows')
  })
  it('formats the files row in both languages', () => {
    expect(en.fmt.filesRow(1, '1')).toBe('[1 file]')
    expect(en.fmt.filesRow(3, '3')).toBe('[3 files]')
    expect(messagesFor('vi').fmt.filesRow(3, '3')).toBe('[3 tệp]')
  })
})

type Leaf = string | ((...args: unknown[]) => unknown)

function leaves(value: unknown, path: string, out: Array<[string, Leaf]>): void {
  if (typeof value === 'string' || typeof value === 'function') {
    out.push([path, value as Leaf])
    return
  }
  for (const [key, child] of Object.entries(value as object)) {
    leaves(child, path === '' ? key : `${path}.${key}`, out)
  }
}

describe('catalogues', () => {
  const english: Array<[string, Leaf]> = []
  leaves(en, '', english)

  it.each(LANGUAGES.map((language) => [language.code, language.messages] as const))(
    '%s has exactly the keys of en and no empty text',
    (_code, messages) => {
      const found: Array<[string, Leaf]> = []
      leaves(messages, '', found)
      expect(found.map(([path]) => path)).toEqual(english.map(([path]) => path))
      for (const [path, leaf] of found) {
        const text = typeof leaf === 'string' ? leaf : String(leaf(...Array(leaf.length).fill(2)))
        expect(text.trim(), path).not.toBe('')
      }
    },
  )

  it('every language has a name in its own language and a BCP 47 locale', () => {
    for (const language of LANGUAGES) {
      expect(language.name.length).toBeGreaterThan(0)
      expect(() => new Intl.NumberFormat(language.locale)).not.toThrow()
    }
  })
})
