import type { DensitySetting } from '@shared/app-settings'
import { useWorkspace } from '../stores/workspace-store-context'

/** Row heights in px per density. Must equal `--size-tree-row` in design/tokens.json (a test checks it). */
export const ROW_HEIGHTS: Record<DensitySetting, number> = { compact: 24, normal: 30, touch: 40 }

export const rowHeight = (density: DensitySetting): number => ROW_HEIGHTS[density]

/** The row height for the active density, for every virtualised list. */
export function useRowHeight(): number {
  return rowHeight(useWorkspace((s) => s.settings.density))
}
