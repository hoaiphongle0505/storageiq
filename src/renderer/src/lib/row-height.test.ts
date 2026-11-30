import { readFileSync } from 'node:fs'
import { describe, expect, it } from 'vitest'
import { DENSITY_SETTINGS } from '@shared/app-settings'
import { rowHeight } from './row-height'

const tokens = JSON.parse(readFileSync('design/tokens.json', 'utf8')) as {
  layout: Record<string, number>
  density: Record<string, Record<string, number>>
}

describe('rowHeight', () => {
  it.each([
    ['compact', 24],
    ['normal', 30],
    ['touch', 40],
  ] as const)('%s rows are %d px', (density, expected) => {
    expect(rowHeight(density)).toBe(expected)
  })

  it('equals the CSS token of each density (the JS maths must match the CSS)', () => {
    for (const density of DENSITY_SETTINGS) {
      const css =
        density === 'normal' ? tokens.layout['tree-row'] : tokens.density[density]?.['tree-row']
      expect(rowHeight(density), density).toBe(css)
    }
  })
})
