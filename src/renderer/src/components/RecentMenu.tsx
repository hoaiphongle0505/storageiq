import { IconChevronDown, IconDelete, IconRecent } from '../lib/icons'
import { useT } from '../lib/use-t'
import { useWorkspace } from '../stores/workspace-store-context'
import { MenuButton } from './MenuButton'
import { RIBBON_BUTTON_CLASS } from './RibbonButton'

/** File tab: the recently scanned folders (the same list as Select's "Recently scanned") and Clear list. */
export function RecentMenu() {
  const t = useT()
  const recent = useWorkspace((s) => s.places.recent)
  const loadMenuData = useWorkspace((s) => s.loadMenuData)
  const startScan = useWorkspace((s) => s.startScan)
  const clearRecent = useWorkspace((s) => s.clearRecent)
  return (
    <MenuButton
      menuLabel={t.recent.menuLabel}
      onOpen={() => void loadMenuData()}
      className={RIBBON_BUTTON_CLASS}
      title={t.recent.tip}
      sections={[
        {
          id: 'recent',
          emptyText: t.recent.none,
          entries: recent.map((path) => ({
            id: `recent:${path}`,
            label: path,
            icon: IconRecent,
            onSelect: () => void startScan(path),
          })),
        },
        {
          id: 'clear',
          entries: [
            {
              id: 'clear',
              label: t.recent.clear,
              icon: IconDelete,
              disabled: recent.length === 0,
              onSelect: () => void clearRecent(),
            },
          ],
        },
      ]}
    >
      <IconRecent aria-hidden="true" focusable={false} />
      <span className="flex items-center gap-0.5">
        {t.recent.button}
        <IconChevronDown aria-hidden="true" focusable={false} />
      </span>
    </MenuButton>
  )
}
