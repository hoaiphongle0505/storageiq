import { useEffect, useMemo, useState } from 'react'
import { uncountedBytes } from '../lib/drive-reconcile'
import { formatBytes, formatCount, formatSize } from '../lib/format'
import { IconWarning } from '../lib/icons'
import { useT } from '../lib/use-t'
import { useDetailTip } from '../lib/use-tip'
import { selectionTotal } from '../lib/selection'
import { rowIndexOf } from '../lib/tree-view-model'
import { ANNOUNCE_INTERVAL_MS, useThrottledAnnouncement } from '../lib/use-throttled-announcement'
import { useAppStore } from '../stores/app-store-context'
import { useWorkspace } from '../stores/workspace-store-context'
import { Dialog } from './Dialog'
import { UnreadableList, unreadableSummary } from './UnreadableList'

/** The selection summary reaches screen readers at most this often (ms). */
const SELECTION_ANNOUNCE_INTERVAL_MS = 500

function Divider() {
  return <span aria-hidden="true" className="h-3 w-px shrink-0 bg-line" />
}

/**
 * Free space of the drive, files found (live), the excluded (unreadable) count that opens the
 * list, and the cluster size with the file system. Progress is announced at most every 5 s.
 */
export function StatusBar() {
  const t = useT()
  const detailTip = useDetailTip()
  const phase = useWorkspace((s) => s.phase)
  const totals = useWorkspace((s) => s.totals)
  const errors = useWorkspace((s) => s.errors)
  const drive = useWorkspace((s) => s.drive)
  const target = useWorkspace((s) => s.target)
  const announcement = useWorkspace((s) => s.announcement)
  const exporting = useWorkspace((s) => s.exporting)
  const selectedIds = useWorkspace((s) => s.selectedIds)
  const lists = useWorkspace((s) => s.lists)
  const unit = useWorkspace((s) => s.unit)
  const appInfo = useAppStore((s) => s.appInfo)
  const [showExcluded, setShowExcluded] = useState(false)

  const scanning = phase === 'scanning'
  const progressText =
    phase === 'empty'
      ? ''
      : scanning
        ? t.status.filesFoundSoFar(formatCount(totals.files))
        : phase === 'failed'
          ? t.status.scanStopped
          : t.status.scanFinished(formatCount(totals.files))
  const announced = useThrottledAnnouncement(progressText, ANNOUNCE_INTERVAL_MS)

  // Several rows: how many, and their total Size (rows inside a selected folder are not added
  // twice; rows that are not loaded yet are counted and make the total "at least").
  const selectionText = useMemo(() => {
    if (selectedIds.size < 2) return ''
    const rows = rowIndexOf(lists)
    const { count, bytes, unknown } = selectionTotal(selectedIds, (id) => rows.get(id) ?? null)
    return t.status.selected(formatCount(count), unknown > 0, formatSize(bytes, unit))
  }, [selectedIds, lists, unit, t])
  const announcedSelection = useThrottledAnnouncement(selectionText, SELECTION_ANNOUNCE_INTERVAL_MS)
  const excluded = totals.errorCount

  // A new scan replaces the list the dialog shows.
  useEffect(() => {
    if (scanning) setShowExcluded(false)
  }, [scanning])

  const uncounted = uncountedBytes(target, phase === 'done', totals.allocatedBytes, drive)

  const usedShare =
    drive !== null && drive.totalBytes > 0
      ? Math.min(1, Math.max(0, (drive.totalBytes - drive.freeBytes) / drive.totalBytes))
      : 0

  return (
    <footer className="flex h-(--size-status-bar) items-center gap-3 border-t border-line bg-panel px-3 text-xs leading-4 font-small text-ink-muted tabular-nums">
      {drive !== null && (
        <span className="flex items-center gap-2">
          <span
            aria-hidden="true"
            className="h-1 w-10 shrink-0 overflow-hidden rounded-pill bg-bar-track"
          >
            <span
              className="block h-full rounded-pill bg-bar-fill"
              style={{ width: `${usedShare * 100}%` }}
            />
          </span>
          <span>
            {t.status.freeSpace(formatBytes(drive.freeBytes), formatBytes(drive.totalBytes))}
          </span>
        </span>
      )}
      {drive !== null && phase !== 'empty' && <Divider />}
      {phase !== 'empty' && <span>{t.status.filesFound(formatCount(totals.files))}</span>}
      {phase !== 'empty' && <Divider />}
      {phase !== 'empty' &&
        (excluded > 0 && phase !== 'scanning' ? (
          <button
            type="button"
            onClick={() => setShowExcluded(true)}
            className="flex min-h-6 items-center gap-1 rounded-control px-1.5 text-ink underline underline-offset-2 transition-colors duration-[120ms] hover:bg-row-hover"
          >
            <IconWarning aria-hidden="true" focusable={false} />
            {t.status.excluded(formatCount(excluded))}
          </button>
        ) : (
          <span>{t.status.excluded(formatCount(excluded))}</span>
        ))}
      {uncounted !== null && <Divider />}
      {uncounted !== null && (
        <span title={detailTip(t.status.uncountedTip)}>
          {t.status.uncounted(formatBytes(uncounted))}
        </span>
      )}
      {phase === 'done' && totals.cloudFiles > 0 && <Divider />}
      {phase === 'done' && totals.cloudFiles > 0 && (
        <span>{t.status.cloudOnly(formatCount(totals.cloudFiles))}</span>
      )}
      {phase === 'done' && totals.linkedFiles > 0 && <Divider />}
      {phase === 'done' && totals.linkedFiles > 0 && (
        <span>{t.status.linkedOnce(formatCount(totals.linkedFiles))}</span>
      )}
      {exporting !== null && <Divider />}
      {exporting !== null && <span>{t.status.exporting}</span>}
      {selectionText !== '' && <Divider />}
      {selectionText !== '' && <span>{selectionText}</span>}
      {drive !== null && <Divider />}
      {drive !== null && (
        <span>
          {t.status.bytesPerCluster(formatCount(drive.clusterBytes))}
          {drive.fileSystem !== '' ? ` (${drive.fileSystem})` : ''}
        </span>
      )}
      {appInfo !== null && (
        <span className="ml-auto shrink-0 text-ink-subtle">StorageIQ {appInfo.version}</span>
      )}
      <span className="sr-only" aria-live="polite">
        {announced}
      </span>
      <span className="sr-only" role="status">
        {announcement}
        {announcedSelection === '' ? '' : ` ${announcedSelection}`}
      </span>
      {showExcluded && (
        <Dialog title={unreadableSummary(errors, excluded)} onClose={() => setShowExcluded(false)}>
          <UnreadableList errors={errors} errorCount={excluded} />
        </Dialog>
      )}
    </footer>
  )
}
