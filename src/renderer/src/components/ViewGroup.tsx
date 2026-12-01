import { useState } from 'react'
import { DENSITY_SETTINGS, THEME_SETTINGS } from '@shared/app-settings'
import { LANGUAGES, LANGUAGE_SETTINGS, type LanguageSetting } from '@shared/i18n'
import { IconChevronDown, IconLanguage, IconTheme, IconTooltips } from '../lib/icons'
import { useT } from '../lib/use-t'
import { useWorkspace } from '../stores/workspace-store-context'
import { MenuButton, type MenuSection } from './MenuButton'
import { RIBBON_BUTTON_CLASS } from './RibbonButton'
import { Group } from './RibbonGroup'

/** Options tab, left group: Tooltips, User Interface (theme, density) and Language. */
export function ViewGroup() {
  const t = useT()
  const settings = useWorkspace((s) => s.settings)
  const changeSetting = useWorkspace((s) => s.changeSetting)
  const [failed, setFailed] = useState(false)

  const save = async (change: Parameters<typeof changeSetting>[0]) => {
    setFailed(false)
    if (!(await changeSetting(change))) setFailed(true)
  }

  const themeNames = {
    system: t.options.userInterface.themeSystem,
    light: t.options.userInterface.themeLight,
    dark: t.options.userInterface.themeDark,
  }
  const densityNames = {
    compact: t.options.userInterface.compact,
    normal: t.options.userInterface.normal,
    touch: t.options.userInterface.touch,
  }
  const tooltipEntries = [
    { key: 'tooltips', label: t.options.tooltips.commands },
    { key: 'tooltipNames', label: t.options.tooltips.names },
    { key: 'tooltipDetails', label: t.options.tooltips.details },
  ] as const
  const tooltipSections: MenuSection[] = [
    {
      id: 'tooltips',
      entries: tooltipEntries.map(({ key, label }) => ({
        id: key,
        label,
        checked: settings[key],
        toggle: true,
        onSelect: () => void save({ key, value: !settings[key] }),
      })),
    },
  ]
  const interfaceSections: MenuSection[] = [
    {
      id: 'theme',
      label: t.options.userInterface.theme,
      entries: THEME_SETTINGS.map((value) => ({
        id: `theme-${value}`,
        label: themeNames[value],
        checked: settings.theme === value,
        onSelect: () => void save({ key: 'theme', value }),
      })),
    },
    {
      id: 'density',
      label: t.options.userInterface.density,
      entries: DENSITY_SETTINGS.map((value) => ({
        id: `density-${value}`,
        label: densityNames[value],
        checked: settings.density === value,
        onSelect: () => void save({ key: 'density', value }),
      })),
    },
  ]
  const languageEntries = LANGUAGE_SETTINGS.map((value: LanguageSetting) => ({
    id: `language-${value}`,
    label:
      value === 'system'
        ? t.options.language.system
        : (LANGUAGES.find((language) => language.code === value)?.name ?? value),
    checked: settings.language === value,
    onSelect: () => void save({ key: 'language', value }),
  }))

  return (
    <Group label={t.options.view}>
      <MenuButton
        menuLabel={t.options.tooltips.label}
        title={t.options.tooltips.tip}
        className={RIBBON_BUTTON_CLASS}
        sections={tooltipSections}
      >
        <IconTooltips aria-hidden="true" focusable={false} />
        <span className="flex items-center gap-0.5">
          {t.options.tooltips.label}
          <IconChevronDown aria-hidden="true" focusable={false} />
        </span>
      </MenuButton>
      <MenuButton
        menuLabel={t.options.userInterface.menuLabel}
        title={t.options.userInterface.tip}
        className={RIBBON_BUTTON_CLASS}
        sections={interfaceSections}
      >
        <IconTheme aria-hidden="true" focusable={false} />
        <span className="flex items-center gap-0.5">
          {t.options.userInterface.label}
          <IconChevronDown aria-hidden="true" focusable={false} />
        </span>
      </MenuButton>
      <MenuButton
        menuLabel={t.options.language.menuLabel}
        title={t.options.language.tip}
        className={RIBBON_BUTTON_CLASS}
        sections={[{ id: 'language', entries: languageEntries }]}
      >
        <IconLanguage aria-hidden="true" focusable={false} />
        <span className="flex items-center gap-0.5">
          {t.options.language.label}
          <IconChevronDown aria-hidden="true" focusable={false} />
        </span>
      </MenuButton>
      {failed && (
        <p role="status" className="max-w-40 self-center text-xs leading-4 text-danger">
          {t.options.saveFailed}
        </p>
      )}
    </Group>
  )
}
