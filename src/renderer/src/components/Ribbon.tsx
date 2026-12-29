import { type ReactNode, useEffect, useId, useRef, useState } from 'react'
import type { SizeMode } from '@shared/tree-types'
import { SIZE_UNITS, type SizeUnit } from '../lib/format'
import {
  type FluentIcon,
  IconAbout,
  IconAge,
  IconCheckUpdates,
  IconChevronDown,
  IconDelete,
  IconExit,
  IconExportCsv,
  IconExportExcel,
  IconExpand,
  IconHelp,
  IconModeAllocated,
  IconModeFiles,
  IconModePercent,
  IconModeSize,
  IconNewFolder,
  IconOpenFolder,
  IconRefresh,
  IconReportProblem,
  IconStop,
  IconTopFiles,
  IconTreemap,
  IconTypes,
  IconWhatsNew,
} from '../lib/icons'
import { useFocusgroupFallback } from '../lib/use-focusgroup'
import { useT } from '../lib/use-t'
import { useTip } from '../lib/use-tip'
import { EXPAND_ALL_LEVELS, type PaneTab } from '../stores/workspace-store'
import { useAppStore } from '../stores/app-store-context'
import { useWorkspace } from '../stores/workspace-store-context'
import { MenuButton } from './MenuButton'
import { OptionsGroup } from './OptionsGroup'
import { ViewGroup } from './ViewGroup'
import {
  NotificationDot,
  RIBBON_BUTTON_CLASS,
  RIBBON_SMALL_CLASS,
  RibbonButton,
} from './RibbonButton'
import { Group } from './RibbonGroup'
import { RecentMenu } from './RecentMenu'
import { SelectMenu } from './SelectMenu'

export type RibbonTab = 'file' | 'home' | 'scan' | 'view' | 'options' | 'help'

const TAB_IDS: RibbonTab[] = ['file', 'home', 'scan', 'view', 'options', 'help']

const MODES: Array<{ mode: SizeMode; icon: FluentIcon }> = [
  { mode: 'size', icon: IconModeSize },
  { mode: 'allocated', icon: IconModeAllocated },
  { mode: 'files', icon: IconModeFiles },
  { mode: 'percent', icon: IconModePercent },
]

const PANE_BUTTONS: Array<{
  tab: Exclude<PaneTab, 'search' | 'cleanup' | 'changes' | 'duplicates'>
  icon: FluentIcon
}> = [
  { tab: 'treemap', icon: IconTreemap },
  { tab: 'top', icon: IconTopFiles },
  { tab: 'types', icon: IconTypes },
  { tab: 'age', icon: IconAge },
]

/** The window's command ribbon: tabs File, Home, Scan, View, Options and Help over a toolbar of groups. */
export function Ribbon({ onAbout }: { onAbout(): void }) {
  const t = useT()
  const tip = useTip()
  const unitLabel = (value: SizeUnit) =>
    value === 'auto' ? t.ribbon.units.auto : value.toUpperCase()
  const [tab, setTab] = useState<RibbonTab>('home')
  const tablistRef = useRef<HTMLDivElement>(null)
  const toolbarRef = useRef<HTMLDivElement>(null)
  const baseId = useId()
  const headerRef = useRef<HTMLElement>(null)
  const collapsed = useWorkspace((s) => s.settings.ribbonCollapsed)
  const changeSetting = useWorkspace((s) => s.changeSetting)
  // A collapsed ribbon opens over the content while a tab is in use, and closes again on leaving it.
  const [peek, setPeek] = useState(false)
  const toggleCollapsed = () => {
    setPeek(false)
    void changeSetting({ key: 'ribbonCollapsed', value: !collapsed })
  }
  const toggleRef = useRef(toggleCollapsed)
  toggleRef.current = toggleCollapsed
  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      if (event.key === 'F1' && event.ctrlKey && !event.shiftKey && !event.altKey) {
        event.preventDefault()
        toggleRef.current()
      }
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [])
  useFocusgroupFallback(tablistRef, 'tablist', tab)
  useFocusgroupFallback(toolbarRef, 'toolbar', tab)

  const phase = useWorkspace((s) => s.phase)
  const target = useWorkspace((s) => s.target)
  const selectedId = useWorkspace((s) => s.selectedId)
  const severalSelected = useWorkspace((s) => s.selectedIds.size > 1)
  const mode = useWorkspace((s) => s.mode)
  const unit = useWorkspace((s) => s.unit)
  const treemapVisible = useWorkspace((s) => s.treemapVisible)
  const paneTab = useWorkspace((s) => s.paneTab)
  const exporting = useWorkspace((s) => s.exporting)
  const exportTree = useWorkspace((s) => s.exportTree)
  const stopScan = useWorkspace((s) => s.stopScan)
  const rescan = useWorkspace((s) => s.rescan)
  const setMode = useWorkspace((s) => s.setMode)
  const setUnit = useWorkspace((s) => s.setUnit)
  const expandLevels = useWorkspace((s) => s.expandLevels)
  const openInExplorer = useWorkspace((s) => s.openInExplorer)
  const createFolder = useWorkspace((s) => s.createFolder)
  const deleteSelection = useWorkspace((s) => s.deleteSelection)
  const togglePane = useWorkspace((s) => s.togglePane)
  const quit = useWorkspace((s) => s.quit)
  const store = useAppStore((s) => s.appInfo?.store === true)
  const checkForUpdates = useWorkspace((s) => s.checkForUpdates)
  const openLink = useWorkspace((s) => s.openLink)
  const openWhatsNew = useWorkspace((s) => s.openWhatsNew)
  const updateState = useWorkspace((s) => s.updateState)
  const updatePending =
    updateState.kind === 'available' ||
    updateState.kind === 'downloading' ||
    updateState.kind === 'ready' ||
    (updateState.kind === 'error' && updateState.during === 'download')

  const scanning = phase === 'scanning'
  const hasTree = phase !== 'empty' && phase !== 'failed'
  const cannotDelete = !hasTree || scanning || selectedId === null
  const cannotExport = phase !== 'done' || exporting !== null

  const scanGroup = (
    <Group label={t.ribbon.groups.scan}>
      <SelectMenu />
      <RibbonButton
        label={t.ribbon.stop.label}
        icon={IconStop}
        disabled={!scanning}
        title={t.ribbon.stop.tip}
        onClick={() => void stopScan()}
      />
      <RibbonButton
        label={t.ribbon.refresh.label}
        icon={IconRefresh}
        disabled={scanning || target === null}
        title={t.ribbon.refresh.tip}
        onClick={() => void rescan()}
      />
    </Group>
  )

  const expandMenu = (
    <MenuButton
      menuLabel={t.ribbon.expand.menuLabel}
      disabled={!hasTree}
      className={RIBBON_BUTTON_CLASS}
      title={t.ribbon.expand.tip}
      sections={[
        {
          id: 'levels',
          entries: [
            ...[1, 2, 3, 4, 5].map((levels) => ({
              id: `level-${levels}`,
              label: t.ribbon.expand.levels(levels),
              onSelect: () => void expandLevels(levels),
            })),
            {
              id: 'all',
              label: t.ribbon.expand.all,
              onSelect: () => void expandLevels(EXPAND_ALL_LEVELS),
            },
          ],
        },
      ]}
    >
      <IconExpand aria-hidden="true" focusable={false} />
      <span className="flex items-center gap-0.5">
        {t.ribbon.expand.button}
        <IconChevronDown aria-hidden="true" focusable={false} />
      </span>
    </MenuButton>
  )

  const modeGroup = (
    <Group label={t.ribbon.groups.mode}>
      {MODES.map((entry) => (
        <RibbonButton
          key={entry.mode}
          label={t.ribbon.modes[entry.mode].label}
          icon={entry.icon}
          title={t.ribbon.modes[entry.mode].tip}
          pressed={mode === entry.mode}
          onClick={() => setMode(entry.mode)}
        />
      ))}
    </Group>
  )

  const unitGroup = (
    <Group label={t.ribbon.groups.unit}>
      <div className="grid grid-cols-2 gap-0.5 self-center rounded-pill bg-sunken p-0.5">
        {SIZE_UNITS.map((value) => (
          <button
            key={value}
            type="button"
            aria-pressed={unit === value}
            title={tip(
              value === 'auto' ? t.ribbon.units.autoTip : t.ribbon.units.tip(unitLabel(value)),
            )}
            onClick={() => setUnit(value)}
            className={RIBBON_SMALL_CLASS}
          >
            {unitLabel(value)}
          </button>
        ))}
      </div>
    </Group>
  )

  const folderGroup = (
    <Group label={t.ribbon.groups.folder}>
      {expandMenu}
      <RibbonButton
        label={t.ribbon.openInExplorer.label}
        icon={IconOpenFolder}
        disabled={!hasTree || selectedId === null || severalSelected}
        title={t.ribbon.openInExplorer.tip}
        onClick={() => {
          if (selectedId !== null) void openInExplorer(selectedId)
        }}
      />
      <RibbonButton
        label={t.ribbon.newFolder.label}
        icon={IconNewFolder}
        disabled={!hasTree || scanning || selectedId === null || severalSelected}
        title={t.ribbon.newFolder.tip}
        onClick={() => {
          if (selectedId !== null) void createFolder(selectedId)
        }}
      />
      <div className="flex items-stretch">
        <RibbonButton
          label={t.ribbon.delete.label}
          icon={IconDelete}
          disabled={cannotDelete}
          title={t.ribbon.delete.tip}
          onClick={() => void deleteSelection(false)}
        />
        <MenuButton
          menuLabel={t.ribbon.delete.menuLabel}
          triggerLabel={t.ribbon.delete.trigger}
          disabled={cannotDelete}
          className="flex min-w-5 items-start justify-center rounded-[9px] px-1 pt-2 text-ink-muted transition-colors duration-[120ms] hover:bg-row-hover hover:text-ink aria-expanded:bg-row-hover aria-disabled:cursor-default aria-disabled:text-ink-subtle aria-disabled:opacity-40 aria-disabled:hover:bg-transparent"
          title={t.ribbon.delete.trigger}
          sections={[
            {
              id: 'delete',
              entries: [
                {
                  id: 'permanent',
                  label: t.ribbon.delete.permanent,
                  onSelect: () => void deleteSelection(true),
                },
              ],
            },
          ]}
        >
          <IconChevronDown aria-hidden="true" focusable={false} />
        </MenuButton>
      </div>
    </Group>
  )

  const helpPanel = (
    <>
      <Group label={t.ribbon.groups.help}>
        <RibbonButton
          label={t.ribbon.help.help.label}
          icon={IconHelp}
          title={t.ribbon.help.help.tip}
          onClick={() => void openLink('help')}
        />
        <RibbonButton
          label={t.ribbon.help.report.label}
          icon={IconReportProblem}
          title={t.ribbon.help.report.tip}
          onClick={() => void openLink('issues')}
        />
      </Group>
      <Group label={t.ribbon.groups.version}>
        <RibbonButton
          label={t.ribbon.help.about.label}
          icon={IconAbout}
          title={t.ribbon.help.about.tip}
          onClick={onAbout}
        />
        {!store && (
          <RibbonButton
            label={t.ribbon.help.checkUpdates.label}
            icon={IconCheckUpdates}
            title={t.ribbon.help.checkUpdates.tip}
            badge={updatePending}
            onClick={() => {
              void checkForUpdates()
              onAbout()
            }}
          />
        )}
        <RibbonButton
          label={t.ribbon.help.whatsNew.label}
          icon={IconWhatsNew}
          title={t.ribbon.help.whatsNew.tip}
          onClick={() => openWhatsNew({ kind: 'history' })}
        />
      </Group>
    </>
  )

  const panels: Record<RibbonTab, ReactNode> = {
    file: (
      <>
        <Group label={t.recent.group}>
          <RecentMenu />
        </Group>
        <Group label={t.ribbon.groups.export}>
          <RibbonButton
            label={t.ribbon.exportCsv.label}
            icon={IconExportCsv}
            disabled={cannotExport}
            title={t.ribbon.exportCsv.tip}
            onClick={() => void exportTree('csv')}
          />
          <RibbonButton
            label={t.ribbon.exportExcel.label}
            icon={IconExportExcel}
            disabled={cannotExport}
            title={t.ribbon.exportExcel.tip}
            onClick={() => void exportTree('xlsx')}
          />
        </Group>
        <Group label={t.ribbon.groups.app}>
          <RibbonButton
            label={t.ribbon.exit.label}
            icon={IconExit}
            title={t.ribbon.exit.tip}
            onClick={() => void quit()}
          />
        </Group>
      </>
    ),
    home: (
      <>
        {scanGroup}
        {modeGroup}
        {unitGroup}
        {folderGroup}
      </>
    ),
    scan: (
      <>
        {scanGroup}
        <Group label={t.ribbon.groups.tree}>{expandMenu}</Group>
      </>
    ),
    view: (
      <>
        {modeGroup}
        {unitGroup}
        <Group label={t.ribbon.groups.pane}>
          {PANE_BUTTONS.map((entry) => (
            <RibbonButton
              key={entry.tab}
              label={t.pane.tabs[entry.tab]}
              icon={entry.icon}
              pressed={treemapVisible && paneTab === entry.tab}
              title={t.ribbon.paneTips[entry.tab]}
              onClick={() => togglePane(entry.tab)}
            />
          ))}
        </Group>
      </>
    ),
    options: (
      <>
        <ViewGroup />
        <OptionsGroup />
      </>
    ),
    help: helpPanel,
  }

  const tabLabel = t.ribbon.tabs[tab]

  return (
    <header
      ref={headerRef}
      className="relative border-b border-line bg-app"
      onKeyDown={(event) => {
        if (event.key === 'Escape' && peek) setPeek(false)
      }}
      onBlur={(event) => {
        if (!headerRef.current?.contains(event.relatedTarget)) setPeek(false)
      }}
    >
      <div className="flex h-(--size-tab-strip) items-end px-1">
        <div
          ref={tablistRef}
          role="tablist"
          aria-label={t.ribbon.label}
          focusgroup="tablist nomemory"
          className="flex h-full flex-1 items-end gap-0.5"
        >
          {TAB_IDS.map((id) => (
            <button
              key={id}
              id={`${baseId}-${id}`}
              type="button"
              role="tab"
              aria-selected={tab === id}
              aria-label={
                id === 'help' && updatePending ? t.ribbon.withUpdate(t.ribbon.tabs.help) : undefined
              }
              onClick={() => {
                setTab(id)
                if (collapsed) setPeek(true)
              }}
              onFocus={() => setTab(id)}
              className="relative min-h-6 rounded-control px-3 text-[13px] leading-[18px] font-medium text-ink-muted transition-colors duration-[120ms] after:absolute after:inset-x-2 after:bottom-0.5 after:h-0.5 after:rounded-[1px] after:bg-accent after:opacity-0 hover:bg-row-hover hover:text-ink aria-selected:font-semibold aria-selected:text-ink aria-selected:after:opacity-100 forced-colors:aria-selected:underline forced-colors:aria-selected:decoration-2 forced-colors:aria-selected:decoration-[Highlight] forced-colors:aria-selected:underline-offset-4"
            >
              {t.ribbon.tabs[id]}
              {id === 'help' && updatePending && <NotificationDot className="top-0.5 right-0.5" />}
            </button>
          ))}
        </div>
        <button
          type="button"
          aria-expanded={!collapsed}
          aria-label={collapsed ? t.ribbon.expandRibbon : t.ribbon.collapse}
          title={tip(collapsed ? t.ribbon.expandRibbon : t.ribbon.collapse)}
          onClick={toggleCollapsed}
          className="mb-0.5 flex size-6 touch:size-10 items-center justify-center rounded-control text-ink-muted hover:bg-row-hover hover:text-ink"
        >
          <IconChevronDown
            aria-hidden="true"
            focusable={false}
            className={collapsed ? '' : 'rotate-180'}
          />
        </button>
      </div>
      {(!collapsed || peek) && (
        <div
          role="tabpanel"
          aria-labelledby={`${baseId}-${tab}`}
          className={`h-(--size-ribbon-body) bg-app px-2 py-1 ${
            collapsed
              ? 'absolute inset-x-0 top-full z-30 border-b border-line shadow-(--elevation-raised)'
              : ''
          }`}
        >
          <div
            ref={toolbarRef}
            role="toolbar"
            aria-label={t.ribbon.commands(tabLabel)}
            focusgroup="toolbar wrap"
            className="flex h-full items-start gap-2"
          >
            {panels[tab]}
          </div>
        </div>
      )}
    </header>
  )
}
