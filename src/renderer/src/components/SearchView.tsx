import {
  type KeyboardEvent,
  type MouseEvent,
  type ReactNode,
  useEffect,
  useMemo,
  useRef,
  useState,
} from 'react'
import { en } from '@shared/i18n/en'
import type { Messages } from '@shared/i18n'
import {
  hasSearchCriteria,
  MAX_SEARCH_TEXT,
  MIN_BYTES_OPTIONS,
  OLDER_THAN_OPTIONS,
  SHOW_OPTIONS,
} from '@shared/search-criteria'
import {
  FILE_CATEGORIES,
  type NodeId,
  type SearchCriteria,
  type SearchResult,
} from '@shared/tree-types'
import { topFilesCsv } from '../lib/csv'
import { activeMessages, formatCount, formatDate, formatSize, middleTruncate } from '../lib/format'
import { useT } from '../lib/use-t'
import { useDetailTip, useNameTip } from '../lib/use-tip'
import { extendBy, rangeTo, selectAll, type Selection, single, toggle } from '../lib/selection'
import { useWorkspace } from '../stores/workspace-store-context'
import { CopyCsvButton } from './CopyCsvButton'
import { FileIcon } from './FileIcon'
import { KnownBadge } from './KnownBadge'
import { PaneShell } from './PaneShell'
import {
  PaneMessage,
  ScanningNote,
  SIDE_ROW_CLASS,
  SideViewError,
  SideViewTable,
} from './SideViewParts'

/** Quiet time after the last edit before the search runs. */
export const SEARCH_DEBOUNCE_MS = 300
export const NO_CRITERIA_TEXT = en.search.noCriteria
export const NO_MATCHES_TEXT = en.search.noMatches
const FOLDER_CHARS = 48
const NO_SELECTION: Selection = { ids: new Set(), activeId: null, anchorId: null }

// Sizes are units, the same in every language; 0 (any) is the catalogue's.
const MIN_BYTES_LABELS: Record<number, string> = {
  1048576: '1 MB',
  10485760: '10 MB',
  104857600: '100 MB',
  1073741824: '1 GB',
}

export function searchRowDomId(id: NodeId): string {
  return `search-row-${id}`
}

/** "1,234 matches" or, when the list is capped, "Showing 1,000 of 12,345 matches". */
export function searchStatusText(
  total: number,
  shown: number,
  t: Messages = activeMessages(),
): string {
  return total > shown
    ? t.search.showing(formatCount(shown), formatCount(total))
    : t.search.matches(formatCount(total), total)
}

function Field({ label, children }: { label: string; children: ReactNode }) {
  return (
    <label className="flex items-center gap-1 text-xs text-ink-muted">
      {label}
      {children}
    </label>
  )
}

const CONTROL_CLASS =
  'h-6 rounded-control border border-line bg-panel px-1.5 text-[13px] leading-[18px] text-ink'

type Status = 'idle' | 'ready' | 'gone' | 'error'

/**
 * Files and folders below the treemap folder that match a name and filters (spec: Phase 6).
 * The criteria live in the workspace store and reset with a new scan. Editing searches again after
 * `SEARCH_DEBOUNCE_MS` of quiet, and an answer that is no longer the newest is dropped. The rows
 * are the scanner's top 1,000; selection, Delete and the Explorer menu work as in the folder tree.
 */
export function SearchView({ height }: { height: number }) {
  const t = useT()
  const nameTip = useNameTip()
  const detailTip = useDetailTip()
  const scanId = useWorkspace((s) => s.scanId)
  const treemapRootId = useWorkspace((s) => s.treemapRootId)
  const revision = useWorkspace((s) => s.revision)
  const mode = useWorkspace((s) => s.mode)
  const unit = useWorkspace((s) => s.unit)
  const criteria = useWorkspace((s) => s.search)
  const focusPending = useWorkspace((s) => s.searchFocusPending)
  const setSearch = useWorkspace((s) => s.setSearch)
  const consumeSearchFocus = useWorkspace((s) => s.consumeSearchFocus)
  const fetchSearch = useWorkspace((s) => s.fetchSearch)
  const deleteIds = useWorkspace((s) => s.deleteIds)
  const reveal = useWorkspace((s) => s.reveal)
  const announce = useWorkspace((s) => s.announce)
  const openInExplorer = useWorkspace((s) => s.openInExplorer)
  const showContextMenu = useWorkspace((s) => s.showContextMenu)
  const copyPaths = useWorkspace((s) => s.copyPaths)

  const [status, setStatus] = useState<Status>('idle')
  const [result, setResult] = useState<SearchResult | null>(null)
  const [attempt, setAttempt] = useState(0)
  const [selection, setSelection] = useState<Selection>(NO_SELECTION)
  const inputRef = useRef<HTMLInputElement>(null)
  const issued = useRef(criteria)

  const rows = useMemo(() => result?.rows ?? [], [result])
  const ids = useMemo(() => rows.map((row) => row.id), [rows])

  useEffect(() => {
    if (!focusPending) return
    inputRef.current?.focus()
    consumeSearchFocus()
  }, [focusPending, consumeSearchFocus])

  useEffect(() => {
    if (scanId === null || treemapRootId === null || !hasSearchCriteria(criteria)) {
      setStatus('idle')
      setResult(null)
      return
    }
    let current = true
    // New criteria wait for a quiet moment; a new tree revision or a retry runs at once.
    const delay = criteria === issued.current ? 0 : SEARCH_DEBOUNCE_MS
    issued.current = criteria
    const timer = setTimeout(() => {
      fetchSearch(criteria).then(
        (next) => {
          if (!current) return
          if (next === null) setStatus('gone')
          else {
            setResult(next)
            setStatus('ready')
          }
        },
        () => {
          if (current) setStatus('error')
        },
      )
    }, delay)
    return () => {
      current = false
      clearTimeout(timer)
    }
  }, [scanId, treemapRootId, revision, mode, criteria, fetchSearch, attempt])

  // The rows belong to one folder of one scan: a selection never outlives them.
  useEffect(() => {
    setSelection(NO_SELECTION)
  }, [scanId, treemapRootId])

  useEffect(() => {
    if (selection.activeId === null) return
    document.getElementById(searchRowDomId(selection.activeId))?.scrollIntoView?.({
      block: 'nearest',
    })
  }, [selection.activeId])

  const activeIndex = selection.activeId === null ? -1 : ids.indexOf(selection.activeId)
  const actionIds = (): NodeId[] => {
    const selected = ids.filter((id) => selection.ids.has(id))
    if (selected.length > 0) return selected
    // A row that left the results is never acted on, even if it is still the active one.
    return selection.activeId !== null && ids.includes(selection.activeId)
      ? [selection.activeId]
      : []
  }
  const edit = (patch: Partial<SearchCriteria>) => setSearch(patch)

  const moveTo = (index: number, event: KeyboardEvent) => {
    const id = ids[Math.max(0, Math.min(ids.length - 1, index))]
    if (id === undefined) return
    if (event.shiftKey) setSelection(rangeTo(selection, ids, id, event.ctrlKey))
    else if (event.ctrlKey) setSelection({ ...selection, activeId: id })
    else setSelection(single(id))
  }

  const openMenuForActive = () => {
    if (selection.activeId === null) return
    const rect = document
      .getElementById(searchRowDomId(selection.activeId))
      ?.getBoundingClientRect()
    void showContextMenu(actionIds(), (rect?.left ?? 0) + 32, rect?.bottom ?? 0, false)
  }

  const onKeyDown = (event: KeyboardEvent<HTMLDivElement>) => {
    if (ids.length === 0) return
    const key = event.key
    const several = selection.ids.size > 1
    let handled = true
    if (key === 'ArrowDown' || key === 'ArrowUp') {
      const delta = key === 'ArrowDown' ? 1 : -1
      if (event.shiftKey && !event.ctrlKey) setSelection(extendBy(selection, ids, delta))
      else moveTo(activeIndex === -1 ? 0 : activeIndex + delta, event)
    } else if (key === 'Home') moveTo(0, event)
    else if (key === 'End') moveTo(ids.length - 1, event)
    else if (key === ' ' && selection.activeId !== null) {
      setSelection(toggle(selection, selection.activeId))
    } else if (event.ctrlKey && key.toLowerCase() === 'a') {
      setSelection(selectAll(ids, selection))
    } else if (key === 'Escape') {
      if (several && selection.activeId !== null) setSelection(single(selection.activeId))
      else handled = false
    } else if (key === 'Enter' && selection.activeId !== null) {
      if (several) announce(t.tree.singleItem)
      else void openInExplorer(selection.activeId)
    } else if ((key === 'F10' && event.shiftKey) || key === 'ContextMenu') {
      openMenuForActive()
    } else if (event.ctrlKey && key.toLowerCase() === 'c' && selection.activeId !== null) {
      void copyPaths(actionIds())
    } else if (key === 'Delete') {
      // Delete: Recycle Bin; Shift+Delete: permanent. Any other modifier leaves the key alone.
      if (event.ctrlKey || event.altKey || event.metaKey) handled = false
      else if (!event.repeat) void deleteIds(actionIds(), event.shiftKey)
    } else handled = false
    if (handled) event.preventDefault()
  }

  const onRowClick = (id: NodeId, event: MouseEvent) => {
    const additive = event.ctrlKey || event.metaKey
    if (event.shiftKey) setSelection(rangeTo(selection, ids, id, additive))
    else if (additive) setSelection(toggle(selection, id))
    else setSelection(single(id))
  }

  const onRowContextMenu = (id: NodeId, event: MouseEvent) => {
    event.preventDefault()
    let sent: NodeId[]
    if (selection.ids.has(id)) {
      setSelection({ ...selection, activeId: id })
      sent = ids.filter((candidate) => selection.ids.has(candidate))
    } else {
      setSelection(single(id))
      sent = [id]
    }
    void showContextMenu(sent, event.clientX, event.clientY, event.shiftKey)
  }

  const sizeLabel = mode === 'allocated' ? t.top.columns.allocated : t.top.columns.size

  let body
  if (status === 'idle') body = <PaneMessage>{t.search.noCriteria}</PaneMessage>
  else if (status === 'gone') body = <PaneMessage>{t.announce.gone}</PaneMessage>
  else if (status === 'error') body = <SideViewError onRetry={() => setAttempt((n) => n + 1)} />
  else if (rows.length === 0) body = <PaneMessage>{t.search.noMatches}</PaneMessage>
  else {
    body = (
      <div className="flex min-h-0 flex-1 flex-col" onKeyDown={onKeyDown}>
        <SideViewTable
          label={t.search.results}
          columns={[
            { label: t.search.columns.name },
            { label: t.search.columns.folder },
            { label: sizeLabel, numeric: true },
            { label: t.search.columns.modified },
          ]}
        >
          {rows.map((row) => {
            const selected = selection.ids.has(row.id)
            const bytes = mode === 'allocated' ? row.allocated : row.size
            return (
              <tr
                key={row.id}
                id={searchRowDomId(row.id)}
                aria-selected={selected}
                data-active={row.id === selection.activeId ? 'true' : undefined}
                onClick={(event) => onRowClick(row.id, event)}
                onDoubleClick={(event) => {
                  if (!event.shiftKey && !event.ctrlKey && !event.metaKey) void reveal(row.id)
                }}
                onContextMenu={(event) => onRowContextMenu(row.id, event)}
                className={`${SIDE_ROW_CLASS} cursor-default select-none ${
                  selected
                    ? 'bg-selection shadow-[inset_2px_0_0_var(--accent)]'
                    : 'hover:bg-row-hover'
                }`}
              >
                <td className="max-w-0 px-3">
                  <span className="flex min-w-0 items-center gap-2">
                    <FileIcon
                      row={{ id: row.id, kind: row.isFolder ? 'folder' : 'file', name: row.name }}
                      root={false}
                    />
                    <KnownBadge name={row.name} kind={row.isFolder ? 'folder' : 'file'} />
                    <span className="min-w-0 truncate" {...nameTip(row.name)}>
                      {row.name}
                    </span>
                  </span>
                </td>
                <td
                  className="truncate px-3 text-ink-muted"
                  {...nameTip(
                    row.folder,
                    middleTruncate(row.folder, FOLDER_CHARS) !== row.folder ? true : undefined,
                  )}
                >
                  {middleTruncate(row.folder, FOLDER_CHARS)}
                </td>
                <td
                  className="px-3 text-right"
                  data-bytes={bytes}
                  title={detailTip(t.fmt.bytes(formatCount(bytes)))}
                >
                  {formatSize(bytes, unit)}
                </td>
                <td className="truncate px-3">{formatDate(row.modifiedMs)}</td>
              </tr>
            )
          })}
        </SideViewTable>
      </div>
    )
  }

  return (
    <PaneShell
      height={height}
      label={t.pane.tabs.search}
      actions={
        <>
          <input
            ref={inputRef}
            type="text"
            aria-label={t.search.nameLabel}
            placeholder={t.search.placeholder}
            maxLength={MAX_SEARCH_TEXT}
            value={criteria.text}
            onChange={(event) => edit({ text: event.target.value })}
            className={`${CONTROL_CLASS} w-48`}
          />
          <Field label={t.search.minSize}>
            <select
              aria-label={t.search.minSize}
              value={criteria.minBytes}
              onChange={(event) =>
                edit({ minBytes: Number(event.target.value) as SearchCriteria['minBytes'] })
              }
              className={CONTROL_CLASS}
            >
              {MIN_BYTES_OPTIONS.map((bytes) => (
                <option key={bytes} value={bytes}>
                  {bytes === 0 ? t.search.any : MIN_BYTES_LABELS[bytes]}
                </option>
              ))}
            </select>
          </Field>
          <Field label={t.search.type}>
            <select
              aria-label={t.search.type}
              value={criteria.category}
              onChange={(event) =>
                edit({ category: event.target.value as SearchCriteria['category'] })
              }
              className={CONTROL_CLASS}
            >
              <option value="all">{t.search.typeAll}</option>
              {FILE_CATEGORIES.map((category) => (
                <option key={category} value={category}>
                  {t.categories[category]}
                </option>
              ))}
            </select>
          </Field>
          <Field label={t.search.age}>
            <select
              aria-label={t.search.age}
              value={criteria.olderThanDays}
              onChange={(event) =>
                edit({
                  olderThanDays: Number(event.target.value) as SearchCriteria['olderThanDays'],
                })
              }
              className={CONTROL_CLASS}
            >
              {OLDER_THAN_OPTIONS.map((days) => (
                <option key={days} value={days}>
                  {days === 0 ? t.search.any : t.search.older[days]}
                </option>
              ))}
            </select>
          </Field>
          <Field label={t.search.show}>
            <select
              aria-label={t.search.show}
              value={criteria.show}
              onChange={(event) => edit({ show: event.target.value as SearchCriteria['show'] })}
              className={CONTROL_CLASS}
            >
              {SHOW_OPTIONS.map((show) => (
                <option key={show} value={show}>
                  {t.search.shows[show]}
                </option>
              ))}
            </select>
          </Field>
          <CopyCsvButton build={() => topFilesCsv(rows)} rows={rows.length} />
        </>
      }
    >
      <ScanningNote />
      {status === 'ready' && result !== null && (
        <p role="status" className="shrink-0 px-3 pb-1 text-xs leading-4 text-ink-muted">
          {searchStatusText(result.total, rows.length, t)}
        </p>
      )}
      {body}
    </PaneShell>
  )
}
