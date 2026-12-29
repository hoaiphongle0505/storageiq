import { Fragment, type MouseEvent } from 'react'
import { formatCount, formatDate, formatSize, middleTruncate } from '../lib/format'
import { useT } from '../lib/use-t'
import { useNameTip } from '../lib/use-tip'
import { useWorkspace } from '../stores/workspace-store-context'
import { Button } from './Button'
import { PaneShell } from './PaneShell'
import { PaneMessage, SIDE_ROW_CLASS, SideViewTable } from './SideViewParts'

/** The folder column is shortened in the middle to this many characters. */
const FOLDER_CHARS = 56

/**
 * Files with identical content below the treemap folder. The search reads files, so nothing starts
 * until the button is pressed, it can be stopped, and it waits for a scan to finish. The view only
 * lists: a row opens in Explorer, or in Explorer's own menu on right-click, where Windows does any
 * deleting (to the Recycle Bin, with its own prompts).
 */
export function DuplicatesView({ height }: { height: number }) {
  const t = useT()
  const nameTip = useNameTip()
  const unit = useWorkspace((s) => s.unit)
  const scanId = useWorkspace((s) => s.scanId)
  const treemapRootId = useWorkspace((s) => s.treemapRootId)
  const scanning = useWorkspace((s) => s.phase === 'scanning')
  const stored = useWorkspace((s) => s.duplicates)
  const find = useWorkspace((s) => s.findDuplicates)
  const stop = useWorkspace((s) => s.cancelDuplicates)
  const openInExplorer = useWorkspace((s) => s.openInExplorer)
  const showContextMenu = useWorkspace((s) => s.showContextMenu)
  // A search belongs to one folder of one scan; for any other folder the view starts fresh.
  const state =
    stored.status !== 'idle' && stored.scanId === scanId && stored.nodeId === treemapRootId
      ? stored
      : null
  const columns = [
    { label: t.duplicates.columns.name },
    { label: t.duplicates.columns.folder },
    { label: t.duplicates.columns.modified },
    { label: t.duplicates.columns.action },
  ]
  const start = (label: string) => (
    <div className="flex items-center gap-3 px-4 py-3 text-ink-muted">
      <Button variant="secondary" busy={scanning || scanId === null} onClick={() => void find()}>
        {label}
      </Button>
      {scanning && <span>{t.duplicates.waitForScan}</span>}
    </div>
  )

  let body
  if (state === null) {
    body = (
      <>
        <PaneMessage>{t.duplicates.intro}</PaneMessage>
        {start(t.duplicates.find)}
      </>
    )
  } else if (state.status === 'running') {
    body = (
      <div role="status" className="flex items-center gap-3 px-4 py-3 text-ink-muted">
        <span>{t.duplicates.running}</span>
        <Button variant="secondary" onClick={() => void stop()}>
          {t.duplicates.stop}
        </Button>
      </div>
    )
  } else if (state.status === 'stopped') {
    body = (
      <>
        <PaneMessage>{t.duplicates.stopped}</PaneMessage>
        {start(t.duplicates.again)}
      </>
    )
  } else if (state.status === 'gone') {
    body = <PaneMessage>{t.announce.gone}</PaneMessage>
  } else if (state.status === 'error') {
    body = (
      <>
        <PaneMessage>{t.side.loadError}</PaneMessage>
        {start(t.side.tryAgain)}
      </>
    )
  } else if (state.status === 'done' && state.result.groups.length === 0) {
    body = (
      <>
        <PaneMessage>{t.duplicates.none}</PaneMessage>
        {start(t.duplicates.again)}
      </>
    )
  } else if (state.status === 'done') {
    const { groups, groupCount, wastedBytes } = state.result
    body = (
      <>
        <div className="flex shrink-0 items-center gap-3 px-3 pb-1">
          <p className="text-[13px] leading-[18px] text-ink-muted">
            {t.duplicates.summary(
              formatCount(groupCount),
              groupCount,
              formatSize(wastedBytes, unit),
            )}
            {groups.length < groupCount &&
              ` ${t.duplicates.limited(formatCount(groups.length), formatCount(groupCount))}`}
          </p>
          {/* Files may have changed since (Explorer's Delete, another program), so it can run again. */}
          <Button variant="secondary" busy={scanning} onClick={() => void find()}>
            {t.duplicates.again}
          </Button>
        </div>
        <SideViewTable label={t.duplicates.label} columns={columns}>
          {groups.map((group, index) => (
            <Fragment key={group.files[0]?.id ?? index}>
              <tr className="bg-row-hover">
                <th
                  scope="colgroup"
                  colSpan={4}
                  className={`${SIDE_ROW_CLASS} px-3 text-left font-semibold`}
                >
                  {t.duplicates.group(
                    formatCount(group.count),
                    formatSize(group.size, unit),
                    formatSize(group.size * (group.count - 1), unit),
                  )}
                  {group.count > group.files.length &&
                    ` · ${t.duplicates.moreFiles(
                      formatCount(group.count - group.files.length),
                      group.count - group.files.length,
                    )}`}
                </th>
              </tr>
              {group.files.map((file) => (
                <tr
                  key={file.id}
                  className="hover:bg-row-hover"
                  onContextMenu={(event: MouseEvent) => {
                    event.preventDefault()
                    void showContextMenu([file.id], event.clientX, event.clientY, event.shiftKey)
                  }}
                >
                  <th scope="row" className={`${SIDE_ROW_CLASS} px-3 text-left font-normal`}>
                    <span className="block truncate" {...nameTip(file.name)}>
                      {file.name}
                    </span>
                  </th>
                  <td
                    className="px-3 text-ink-muted"
                    {...nameTip(
                      file.folder,
                      middleTruncate(file.folder, FOLDER_CHARS) !== file.folder ? true : undefined,
                    )}
                  >
                    {middleTruncate(file.folder, FOLDER_CHARS)}
                  </td>
                  <td className="px-3">{formatDate(file.modifiedMs)}</td>
                  <td className="px-3">
                    <Button
                      variant="secondary"
                      aria-label={t.duplicates.openTip(file.name)}
                      onClick={() => void openInExplorer(file.id)}
                    >
                      {t.duplicates.open}
                    </Button>
                  </td>
                </tr>
              ))}
            </Fragment>
          ))}
        </SideViewTable>
      </>
    )
  }

  return (
    <PaneShell height={height} label={t.pane.tabs.duplicates}>
      {body}
    </PaneShell>
  )
}
