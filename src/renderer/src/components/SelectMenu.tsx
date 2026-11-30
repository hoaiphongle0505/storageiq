import {
  IconChevronDown,
  IconChooseFolder,
  IconCloud,
  IconDocuments,
  IconDrive,
  IconRecent,
  IconSelect,
  IconUsbDrive,
} from '../lib/icons'
import { useT } from '../lib/use-t'
import { useWorkspace } from '../stores/workspace-store-context'
import { MenuButton, type MenuSection } from './MenuButton'
import { RIBBON_BUTTON_CLASS } from './RibbonButton'

/** Ribbon "Select" button: drives, Documents and cloud, recently scanned, choose a folder. */
export function SelectMenu() {
  const t = useT()
  const drives = useWorkspace((s) => s.drives)
  const places = useWorkspace((s) => s.places)
  const loadMenuData = useWorkspace((s) => s.loadMenuData)
  const startScan = useWorkspace((s) => s.startScan)
  const chooseFolder = useWorkspace((s) => s.chooseFolder)
  const folderPickerOpen = useWorkspace((s) => s.folderPickerOpen)

  const sections: MenuSection[] = [
    {
      id: 'drives',
      label: t.select.drives,
      emptyText: t.select.none,
      entries: drives.map((drive) => ({
        id: drive.root,
        label: `${drive.label} (${drive.root.slice(0, 2)})`,
        icon: drive.kind === 'removable' ? IconUsbDrive : IconDrive,
        onSelect: () => void startScan(drive.root),
      })),
    },
    {
      id: 'places',
      label: t.select.documentsAndCloud,
      emptyText: t.select.none,
      entries: places.places.map((place) => ({
        id: place.path,
        label: place.kind === 'documents' ? t.select.documents : place.label,
        icon: place.kind === 'documents' ? IconDocuments : IconCloud,
        onSelect: () => void startScan(place.path),
      })),
    },
    {
      id: 'recent',
      label: t.select.recentlyScanned,
      emptyText: t.select.none,
      entries: places.recent.map((path) => ({
        id: `recent:${path}`,
        label: path,
        icon: IconRecent,
        onSelect: () => void startScan(path),
      })),
    },
    {
      id: 'directory',
      label: t.select.directory,
      entries: [
        {
          id: 'choose',
          label: t.select.choose,
          icon: IconChooseFolder,
          disabled: folderPickerOpen,
          onSelect: () => void chooseFolder(),
        },
      ],
    },
  ]

  return (
    <MenuButton
      menuLabel={t.select.menuLabel}
      sections={sections}
      onOpen={() => void loadMenuData()}
      className={RIBBON_BUTTON_CLASS}
      title={t.select.tip}
    >
      <IconSelect aria-hidden="true" focusable={false} />
      <span className="flex items-center gap-0.5">
        {t.select.label}
        <IconChevronDown aria-hidden="true" focusable={false} />
      </span>
    </MenuButton>
  )
}
