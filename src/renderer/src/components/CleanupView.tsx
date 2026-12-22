import type { MouseEvent } from 'react'
import { formatCount, formatSize, middleTruncate } from '../lib/format'
import { useSideView } from '../lib/use-side-view'
import { useT } from '../lib/use-t'
import { useDetailTip, useNameTip } from '../lib/use-tip'
import { useWorkspace } from '../stores/workspace-store-context'
import { Button } from './Button'
import { KnownMark, knownText } from './KnownBadge'
import { PaneShell } from './PaneShell'
import {
  PaneMessage,
  ScanningNote,
  SIDE_ROW_CLASS,
  SideViewError,
  SideViewTable,
} from './SideViewParts'

/** The folder column is shortened in the middle to this many characters. */
const FOLDER_CHARS = 48

/**
 * The well-known cache, temp and build folders below the treemap folder, biggest first, with what
 * each is and how careful to be. It only lists: a row opens in Explorer, or in Explorer's own menu
 * on right-click, so Windows does the deleting (to the Recycle Bin, with its own prompts).
 * The Mode ranks the rows like Top files.
 */
export function CleanupView({ height }: { height: number }) {
  const t = useT()
  const nameTip = useNameTip()
  const detailTip = useDetailTip()
  const mode = useWorkspace((s) => s.mode)
  const unit = useWorkspace((s) => s.unit)
  const fetchCleanup = useWorkspace((s) => s.fetchCleanup)
  const openInExplorer = useWorkspace((s) => s.openInExplorer)
  const showContextMenu = useWorkspace((s) => s.showContextMenu)
  const state = useSideView(fetchCleanup, mode)
  const rows = state.status === 'ready' ? state.rows : null
  const by = mode === 'allocated' ? 'allocated' : 'size'
  const sum = (safety: 'safe' | 'careful') =>
    (rows ?? []).reduce((total, row) => (row.safety === safety ? total + row[by] : total), 0)
  const safe = sum('safe')
  const careful = sum('careful')
  const columns = [
    { label: t.cleanup.columns.item },
    { label: t.cleanup.columns.what },
    { label: t.cleanup.columns.size, numeric: true },
    { label: t.cleanup.columns.allocated, numeric: true },
    { label: t.cleanup.columns.folder },
    { label: t.cleanup.columns.action },
  ]

  return (
    <PaneShell height={height} label={t.pane.tabs.cleanup}>
      <ScanningNote />
      {state.status === 'gone' && <PaneMessage>{t.announce.gone}</PaneMessage>}
      {state.status === 'error' && <SideViewError onRetry={state.retry} />}
      {rows !== null && (
        <>
          <p className="shrink-0 px-3 pb-1 text-[13px] leading-[18px] text-ink-muted">
            <span className="font-semibold text-success">
              {t.cleanup.safeTotal(formatSize(safe, unit))}
            </span>
            {careful > 0 && (
              <>
                {' · '}
                <span className="font-semibold text-warning">
                  {t.cleanup.carefulTotal(formatSize(careful, unit))}
                </span>
              </>
            )}
            {' · '}
            {t.cleanup.note}
          </p>
          {rows.length === 0 ? (
            <PaneMessage>{t.cleanup.empty}</PaneMessage>
          ) : (
            <SideViewTable label={t.cleanup.label} columns={columns}>
              {rows.map((row) => (
                <tr
                  key={row.id}
                  className="hover:bg-row-hover"
                  onContextMenu={(event: MouseEvent) => {
                    event.preventDefault()
                    void showContextMenu([row.id], event.clientX, event.clientY, event.shiftKey)
                  }}
                >
                  <th scope="row" className={`${SIDE_ROW_CLASS} px-3 text-left font-normal`}>
                    <span className="flex items-center gap-2">
                      <KnownMark item={{ id: row.itemId, safety: row.safety }} />
                      <span className="truncate" {...nameTip(row.name)}>
                        {row.name}
                      </span>
                    </span>
                  </th>
                  <td
                    className="max-w-[26rem] truncate px-3 text-ink-muted"
                    title={detailTip(knownText(t, { id: row.itemId, safety: row.safety }))}
                  >
                    {t.known.items[row.itemId].what}
                  </td>
                  <td
                    className="px-3 text-right"
                    title={detailTip(t.fmt.bytes(formatCount(row.size)))}
                  >
                    {formatSize(row.size, unit)}
                  </td>
                  <td
                    className="px-3 text-right"
                    title={detailTip(t.fmt.bytes(formatCount(row.allocated)))}
                  >
                    {formatSize(row.allocated, unit)}
                  </td>
                  <td
                    className="px-3 text-ink-muted"
                    {...nameTip(
                      row.folder,
                      middleTruncate(row.folder, FOLDER_CHARS) !== row.folder ? true : undefined,
                    )}
                  >
                    {middleTruncate(row.folder, FOLDER_CHARS)}
                  </td>
                  <td className="px-3">
                    <Button
                      variant="secondary"
                      aria-label={t.cleanup.openTip(row.name)}
                      onClick={() => void openInExplorer(row.id)}
                    >
                      {t.cleanup.open}
                    </Button>
                  </td>
                </tr>
              ))}
            </SideViewTable>
          )}
        </>
      )}
    </PaneShell>
  )
}
