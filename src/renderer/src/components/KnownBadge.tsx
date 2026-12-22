import { knownItem, type KnownItem, type KnownKind, type KnownSafety } from '@shared/known-items'
import type { Messages } from '@shared/i18n/messages'
import { useT } from '../lib/use-t'
import { useDetailTip } from '../lib/use-tip'

const LOOK: Record<KnownSafety, { glyph: string; className: string }> = {
  safe: { glyph: '✓', className: 'bg-success-subtle text-success' },
  careful: { glyph: '!', className: 'bg-warning-subtle text-warning' },
  keep: { glyph: '×', className: 'bg-danger-subtle text-danger' },
}

/** The level, what the item is and what to do, one line each. */
export function knownText(t: Messages, item: KnownItem): string {
  const { what, advice } = t.known.items[item.id]
  return [t.known.safety[item.safety], what, advice].join('\n')
}

/** The explanation of a row for its details tip, or undefined when the name is not a known one. */
export function knownLines(t: Messages, name: string, kind: string): string | undefined {
  const item = kind === 'folder' || kind === 'file' ? knownItem(name, kind) : undefined
  return item ? knownText(t, item) : undefined
}

/**
 * A small mark before the name of a well-known space hog (WinSxS, hiberfil.sys...). Colour and a
 * glyph say the level; the accessible name says it too; the tip explains. Nothing for other names.
 */
export function KnownBadge({ name, kind }: { name: string; kind: KnownKind }) {
  const item = knownItem(name, kind)
  return item ? <KnownMark item={item} /> : null
}

/** The mark itself, for a row that already knows its item (the Cleanup view). */
export function KnownMark({ item }: { item: KnownItem }) {
  const t = useT()
  const detailTip = useDetailTip()
  const { glyph, className } = LOOK[item.safety]
  return (
    <span
      role="img"
      aria-label={t.known.safety[item.safety]}
      title={detailTip(knownText(t, item))}
      className={`relative inline-flex size-[18px] shrink-0 items-center justify-center rounded-full text-xs leading-none font-bold ring-1 ring-current ${className}`}
    >
      {glyph}
    </span>
  )
}
