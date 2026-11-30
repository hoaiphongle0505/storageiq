import type { FileCategory, TreemapLayout } from '@shared/tree-types'
import { activeMessages, formatBytes, formatShare } from '../lib/format'
import { useT } from '../lib/use-t'

export type LegendItem =
  | { kind: 'category'; category: FileCategory; label: string; share: number }
  | { kind: 'free'; label: string; bytes: number }
  | { kind: 'mixed'; label: string }

/** File types of the laid-out folder by share, then free space and mixed folders when drawn. */
export function legendItems(layout: TreemapLayout): LegendItem[] {
  const t = activeMessages()
  const total = layout.categories.reduce((sum, entry) => sum + entry.bytes, 0)
  const items: LegendItem[] = layout.categories.map((entry) => ({
    kind: 'category',
    category: entry.category,
    label: t.categories[entry.category],
    share: total > 0 ? entry.bytes / total : 0,
  }))
  const free = layout.rects.find((rect) => rect.kind === 'free')
  if (free) items.push({ kind: 'free', label: t.treemap.free, bytes: free.value })
  const mixed = layout.rects.some(
    (rect) =>
      (rect.kind === 'folder' || rect.kind === 'files') && !rect.nested && rect.category === null,
  )
  if (mixed) items.push({ kind: 'mixed', label: t.treemap.mixed })
  return items
}

// A filled colour chip, not an empty box: the category fill, the 3:1 outline and a darker lower
// edge like the treemap tiles' shading, so even the pale "Other" fill never reads as a checkbox.
const SWATCH =
  'size-2.5 shrink-0 rounded-[3px] border border-line-strong shadow-[inset_0_-3px_0_0_rgb(0_0_0/0.14)] forced-colors:hidden'

function swatchStyle(item: LegendItem): { background: string } {
  if (item.kind === 'category') return { background: `var(--treemap-${item.category})` }
  if (item.kind === 'free') {
    return {
      background:
        'repeating-linear-gradient(45deg, var(--treemap-free-hatch) 0 1px, var(--treemap-free) 1px 4px)',
    }
  }
  return { background: 'var(--treemap-folder)' }
}

/** The colour chip of one file type, as in the legend (the Types view uses it too). */
export function CategorySwatch({ category }: { category: FileCategory }) {
  return (
    <span
      aria-hidden="true"
      className={SWATCH}
      style={{ background: `var(--treemap-${category})` }}
    />
  )
}

/** One row under the treemap that names the colours: file types with their shares. */
export function TreemapLegend({ layout }: { layout: TreemapLayout | null }) {
  const t = useT()
  // `legendItems` reads the active language, which `useT` re-renders for.
  const items = layout === null ? [] : legendItems(layout)
  return (
    <div className="h-(--size-treemap-legend) shrink-0 overflow-hidden">
      {items.length > 0 && (
        <ul
          aria-label={t.treemap.legendLabel}
          className="flex size-full items-center gap-3 overflow-x-auto px-3 text-xs leading-4 font-small whitespace-nowrap tabular-nums"
        >
          {items.map((item) => (
            <li
              key={item.kind === 'category' ? item.category : item.kind}
              className="flex items-center gap-1.5"
            >
              <span aria-hidden="true" className={SWATCH} style={swatchStyle(item)} />
              <span className="text-ink">{item.label}</span>
              {item.kind === 'category' && (
                <span className="text-ink-muted">{formatShare(item.share)}</span>
              )}
              {item.kind === 'free' && (
                <span className="text-ink-muted">{formatBytes(item.bytes)}</span>
              )}
            </li>
          ))}
        </ul>
      )}
    </div>
  )
}
