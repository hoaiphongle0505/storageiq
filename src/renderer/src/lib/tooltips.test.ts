import { readdirSync, readFileSync } from 'node:fs'
import path from 'node:path'
import { describe, expect, it } from 'vitest'

const DIR = path.resolve('src/renderer/src/components')
/** The tip hooks a `title` may go through: commands, details (names set theirs on hover). */
const TIP_CALLS = ['title={tip(', 'title={detailTip(']
/** Components that apply `tip()` to their own `title` prop, and the dialog heading. */
const GATED_TAGS = new Set(['RibbonButton', 'MenuButton', 'Dialog'])

describe('hover tips', () => {
  const files = readdirSync(DIR).filter((f) => f.endsWith('.tsx') && !f.endsWith('.test.tsx'))

  it.each(files)('%s routes every title attribute through useTip', (file) => {
    const source = readFileSync(path.join(DIR, file), 'utf8')
    for (const match of source.matchAll(/\btitle=/g)) {
      const at = match.index ?? 0
      const tag = /^<([A-Za-z]+)/.exec(source.slice(source.lastIndexOf('<', at)))?.[1] ?? ''
      if (GATED_TAGS.has(tag)) continue
      expect(
        TIP_CALLS.some((call) => source.startsWith(call, at)),
        `${file}: <${tag} title=…>`,
      ).toBe(true)
    }
  })
})
