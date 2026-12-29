import { formatDate, formatSize, middleTruncate, formatCount } from '../lib/format'
import { useSideView } from '../lib/use-side-view'
import { useT } from '../lib/use-t'
import { useDetailTip, useNameTip } from '../lib/use-tip'
import { useWorkspace } from '../stores/workspace-store-context'
import { PaneShell } from './PaneShell'
import { PaneMessage, SIDE_ROW_CLASS, SideViewError, SideViewTable } from './SideViewParts'

/** The folder column is shortened in the middle to this many characters. */
const FOLDER_CHARS = 64

/**
 * The folders that grew or shrank since the last scan of the same place, the biggest change first.
 * It only reports: the last scan's folders are kept by main, and nothing here changes a file.
 */
export function ChangesView({ height }: { height: number }) {
  const t = useT()
  const nameTip = useNameTip()
  const detailTip = useDetailTip()
  const unit = useWorkspace((s) => s.unit)
  const fetchChanges = useWorkspace((s) => s.fetchChanges)
  const state = useSideView(fetchChanges)
  const result = state.status === 'ready' ? state.rows : null
  const columns = [
    { label: t.changes.columns.folder },
    { label: t.changes.columns.before, numeric: true },
    { label: t.changes.columns.now, numeric: true },
    { label: t.changes.columns.change, numeric: true },
  ]

  return (
    <PaneShell height={height} label={t.pane.tabs.changes}>
      {state.status === 'gone' && <PaneMessage>{t.announce.gone}</PaneMessage>}
      {state.status === 'error' && <SideViewError onRetry={state.retry} />}
      {result?.kind === 'unavailable' && <PaneMessage>{t.changes.unavailable}</PaneMessage>}
      {result?.kind === 'first' && <PaneMessage>{t.changes.first}</PaneMessage>}
      {result?.kind === 'compared' && (
        <>
          <p className="shrink-0 px-3 pb-1 text-[13px] leading-[18px] text-ink-muted">
            {t.changes.comparedWith(formatDate(result.previousAt))} {t.changes.note}
          </p>
          {result.rows.length === 0 ? (
            <PaneMessage>{t.changes.none}</PaneMessage>
          ) : (
            <SideViewTable label={t.changes.label} columns={columns}>
              {result.rows.map((row) => (
                <tr key={row.path} className="hover:bg-row-hover">
                  <th scope="row" className={`${SIDE_ROW_CLASS} px-3 text-left font-normal`}>
                    <span
                      className="block truncate"
                      {...nameTip(
                        row.path,
                        middleTruncate(row.path, FOLDER_CHARS) !== row.path ? true : undefined,
                      )}
                    >
                      {middleTruncate(row.path, FOLDER_CHARS)}
                    </span>
                  </th>
                  <td className="px-3 text-right text-ink-muted">{formatSize(row.before, unit)}</td>
                  <td className="px-3 text-right">{formatSize(row.now, unit)}</td>
                  <td
                    className={`px-3 text-right font-semibold ${row.change > 0 ? 'text-warning' : 'text-success'}`}
                    title={detailTip(
                      `${row.change > 0 ? '+' : '−'}${t.fmt.bytes(formatCount(Math.abs(row.change)))}`,
                    )}
                  >
                    {row.change > 0 ? '+' : '−'}
                    {formatSize(Math.abs(row.change), unit)}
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
