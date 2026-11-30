import { readFileSync } from 'node:fs'
import { describe, expect, it } from 'vitest'

const css = readFileSync('design/tokens.css', 'utf8').replace(/\r\n/g, '\n')

const colours = (text: string) =>
  text
    .split('\n')
    .map((line) => line.trim())
    .filter((line) => /^--(surface|ink|accent|treemap)-/.test(line))

describe('tokens.css theme selectors', () => {
  it('has the explicit light and dark selectors and the system media rule', () => {
    expect(css).toMatch(/:root\[data-theme="light"\] \{\n {2}color-scheme: light;/)
    expect(css).toMatch(/:root\[data-theme="dark"\] \{\n {2}color-scheme: dark;/)
    expect(css).toContain('@media (prefers-color-scheme: dark) {')
    expect(css).toContain(':root:not([data-theme="light"]) {')
    expect(css).toMatch(/:root \{\n {2}color-scheme: light dark;/)
  })

  it('the explicit dark block and the system dark block carry the same colours', () => {
    const explicitStart = css.indexOf(':root[data-theme="dark"] {')
    const mediaStart = css.indexOf('@media (prefers-color-scheme: dark)')
    const explicit = colours(css.slice(explicitStart, mediaStart))
    const system = colours(css.slice(mediaStart))
    expect(explicit.length).toBeGreaterThan(20)
    expect(system).toEqual(explicit)
  })
})

describe('tokens.css density blocks', () => {
  const SPEC = {
    compact: {
      'tree-row': 24,
      'header-row': 28,
      'level-bar': 30,
      'status-bar': 22,
      'ribbon-body': 92,
    },
    touch: {
      'tree-row': 40,
      'header-row': 40,
      'level-bar': 44,
      'status-bar': 30,
      'ribbon-body': 104,
    },
  } as const

  it.each(Object.entries(SPEC))(
    '%s overrides every layout token of the spec table',
    (density, tokens) => {
      const start = css.indexOf(`:root[data-density="${density}"] {`)
      expect(start).toBeGreaterThanOrEqual(0)
      const block = css.slice(start, css.indexOf('}', start))
      for (const [name, value] of Object.entries(tokens)) {
        expect(block, `${density} ${name}`).toContain(`--size-${name}: ${value}px;`)
      }
    },
  )

  it('normal keeps the base layout values', () => {
    for (const [name, value] of Object.entries({
      'tree-row': 30,
      'header-row': 32,
      'level-bar': 36,
      'status-bar': 26,
      'ribbon-body': 92,
    })) {
      expect(css).toContain(`--size-${name}: ${value}px;`)
    }
  })
})
