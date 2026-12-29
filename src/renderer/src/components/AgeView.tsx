import { ageCsv } from '../lib/csv'
import { formatCount, formatSize, percentOf } from '../lib/format'
import { totalSize } from '../lib/side-view-model'
import { useSideView } from '../lib/use-side-view'
import { useT } from '../lib/use-t'
import { useDetailTip } from '../lib/use-tip'
import { useWorkspace } from '../stores/workspace-store-context'
import { AgeChart } from './AgeChart'
import { ChartLayout, ChartToggle } from './ChartParts'
import { CopyCsvButton } from './CopyCsvButton'
import { PaneShell } from './PaneShell'
import {
  PaneMessage,
  ScanningNote,
  ShareBar,
  ShowFilesButton,
  SIDE_ROW_CLASS,
  SideViewError,
  SideViewTable,
} from './SideViewParts'

/**
 * The space used by files of each modification age below the treemap folder. The scanner always
 * returns all 8 buckets, in order, so empty ones show too; "Unknown date" also holds files dated
 * in the future.
 */
export function AgeView({ height }: { height: number }) {
  const t = useT()
  const detailTip = useDetailTip()
  const columns = [
    { label: t.age.columns.age },
    { label: t.age.columns.size, numeric: true },
    { label: t.age.columns.allocated, numeric: true },
    { label: t.age.columns.files, numeric: true },
    { label: t.types.columns.share },
  ]
  const unit = useWorkspace((s) => s.unit)
  const fetchAges = useWorkspace((s) => s.fetchAges)
  const state = useSideView(fetchAges)
  const rows = state.status === 'ready' ? state.rows : null
  const total = rows === null ? 0 : totalSize(rows)

  return (
    <PaneShell
      height={height}
      label={t.pane.tabs.age}
      actions={
        <>
          <ChartToggle />
          <CopyCsvButton build={() => ageCsv(rows ?? [])} rows={rows === null ? 0 : rows.length} />
        </>
      }
    >
      <ScanningNote />
      {state.status === 'gone' && <PaneMessage>{t.announce.gone}</PaneMessage>}
      {state.status === 'error' && <SideViewError onRetry={state.retry} />}
      {rows !== null && (
        <ChartLayout chart={<AgeChart rows={rows} />}>
          <SideViewTable label={t.age.label} columns={columns}>
            {rows.map((row) => (
              <tr key={row.id} className="hover:bg-row-hover">
                <th scope="row" className={`${SIDE_ROW_CLASS} px-3 text-left font-normal`}>
                  {row.files === 0 ? (
                    t.age.buckets[row.id]
                  ) : (
                    <ShowFilesButton
                      what={t.age.buckets[row.id]}
                      filter={{ by: 'age', bucket: row.id }}
                    >
                      {t.age.buckets[row.id]}
                    </ShowFilesButton>
                  )}
                </th>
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
                <td className="px-3 text-right">{formatCount(row.files)}</td>
                <td className="px-3">
                  <ShareBar share={percentOf(row.size, total)} />
                </td>
              </tr>
            ))}
          </SideViewTable>
        </ChartLayout>
      )}
    </PaneShell>
  )
}
