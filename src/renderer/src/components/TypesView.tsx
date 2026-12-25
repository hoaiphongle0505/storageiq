import { useEffect, useState } from 'react'
import type { IconImage } from '@shared/ipc-contract'
import { typesCsv } from '../lib/csv'
import { formatCount, formatSize, percentOf } from '../lib/format'
import { en } from '@shared/i18n/en'
import { IconRowFile } from '../lib/icons'
import { totalSize, typeIconKey, typeIconKeys } from '../lib/side-view-model'
import { useSideView } from '../lib/use-side-view'
import { useT } from '../lib/use-t'
import { useTip } from '../lib/use-tip'
import { useWorkspace } from '../stores/workspace-store-context'
import { ChartLayout, ChartToggle } from './ChartParts'
import { CopyCsvButton } from './CopyCsvButton'
import { LARGE_ICON_MIN_DPR } from './FileIcon'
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
import { CategorySwatch } from './TreemapLegend'
import { TypesChart } from './TypesChart'

export const NO_TYPES_TEXT = en.types.empty
/** A type's Windows icon (16 CSS px, like the tree's), or the file placeholder until it arrives. */
function TypeIcon({ image }: { image: IconImage | undefined }) {
  if (image === undefined) {
    return (
      <IconRowFile
        aria-hidden="true"
        focusable={false}
        className="size-4 shrink-0 text-ink-muted"
      />
    )
  }
  const large = window.devicePixelRatio >= LARGE_ICON_MIN_DPR
  return (
    <img
      src={large ? image.large : image.small}
      width={16}
      height={16}
      alt=""
      aria-hidden="true"
      draggable={false}
      className="size-4 shrink-0 object-contain"
    />
  )
}

/**
 * The space each file extension uses below the treemap folder: Windows' icon and the extension,
 * the file type with its treemap colour, Size, Allocated, Files and a "% of folder" bar. Sorted by
 * Size; the scanner folds extensions beyond the 500 biggest into "Other extensions".
 */
export function TypesView({ height }: { height: number }) {
  const t = useT()
  const tip = useTip()
  const columns = [
    { label: t.types.columns.extension },
    { label: t.types.columns.category },
    { label: t.types.columns.size, numeric: true },
    { label: t.types.columns.allocated, numeric: true },
    { label: t.types.columns.files, numeric: true },
    { label: t.types.columns.share },
  ]
  const unit = useWorkspace((s) => s.unit)
  const fetchTypes = useWorkspace((s) => s.fetchTypes)
  const loadTypeIcons = useWorkspace((s) => s.loadTypeIcons)
  const state = useSideView(fetchTypes)
  const rows = state.status === 'ready' ? state.rows : null
  const [icons, setIcons] = useState<Record<string, IconImage>>({})

  useEffect(() => {
    if (rows === null) return
    let current = true
    void loadTypeIcons(typeIconKeys(rows)).then((found) => {
      if (current) setIcons((known) => ({ ...known, ...found }))
    })
    return () => {
      current = false
    }
  }, [rows, loadTypeIcons])

  const total = rows === null ? 0 : totalSize(rows)

  return (
    <PaneShell
      height={height}
      label={t.pane.tabs.types}
      actions={
        <>
          <ChartToggle />
          <CopyCsvButton
            build={() => typesCsv(rows ?? [])}
            rows={rows === null ? 0 : rows.length}
          />
        </>
      }
    >
      <ScanningNote />
      {state.status === 'gone' && <PaneMessage>{t.announce.gone}</PaneMessage>}
      {state.status === 'error' && <SideViewError onRetry={state.retry} />}
      {rows !== null && rows.length === 0 && <PaneMessage>{t.types.empty}</PaneMessage>}
      {rows !== null && rows.length > 0 && (
        <ChartLayout chart={<TypesChart rows={rows} />}>
          <SideViewTable label={t.types.label} columns={columns}>
            {rows.map((row) => {
              const key = typeIconKey(row)
              return (
                <tr key={`${row.kind}:${row.ext}`} className="hover:bg-row-hover">
                  <td className={`${SIDE_ROW_CLASS} px-3`}>
                    <span className="flex min-w-0 items-center gap-2">
                      <TypeIcon image={key === null ? undefined : icons[key]} />
                      {row.kind === 'other' ? (
                        <span className="truncate">{t.types.otherExtensions}</span>
                      ) : (
                        <ShowFilesButton
                          what={row.kind === 'none' ? t.types.noExtension : `.${row.ext}`}
                          filter={{ by: 'ext', ext: row.ext }}
                        >
                          {row.kind === 'none' ? t.types.noExtension : `.${row.ext}`}
                        </ShowFilesButton>
                      )}
                    </span>
                  </td>
                  <td className="px-3">
                    <span className="flex items-center gap-1.5">
                      {row.category !== null && <CategorySwatch category={row.category} />}
                      {row.category === null ? '' : t.categories[row.category]}
                    </span>
                  </td>
                  <td className="px-3 text-right" title={tip(t.fmt.bytes(formatCount(row.size)))}>
                    {formatSize(row.size, unit)}
                  </td>
                  <td
                    className="px-3 text-right"
                    title={tip(t.fmt.bytes(formatCount(row.allocated)))}
                  >
                    {formatSize(row.allocated, unit)}
                  </td>
                  <td className="px-3 text-right">{formatCount(row.files)}</td>
                  <td className="px-3">
                    <ShareBar share={percentOf(row.size, total)} />
                  </td>
                </tr>
              )
            })}
          </SideViewTable>
        </ChartLayout>
      )}
    </PaneShell>
  )
}
