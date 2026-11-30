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
