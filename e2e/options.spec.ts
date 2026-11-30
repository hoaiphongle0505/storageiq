import { readFileSync } from 'node:fs'
import path from 'node:path'
import { type ElectronApplication, expect, type Page, test } from '@playwright/test'
import { en } from '../src/shared/i18n/en'
import { vi } from '../src/shared/i18n/vi'
import { createScanFixture, type ScanFixture } from './support/fixture'
import { launchApp } from './support/launch'
import { ribbonButton, scanFolder } from './support/workspace'

let app: ElectronApplication | undefined
let page: Page
let userData = ''
let fixture: ScanFixture | undefined

test.beforeEach(async () => {
  const launched = await launchApp()
  app = launched.app
  page = launched.page
  userData = launched.userData
})
test.afterEach(async () => {
  await app?.close()
  app = undefined
  fixture?.remove()
  fixture = undefined
})

const openTab = (name: string) => page.getByRole('tab', { name, exact: true }).click()
const saved = () =>
  JSON.parse(readFileSync(path.join(userData, 'settings.json'), 'utf8')) as Record<string, unknown>

test('switching to Tiếng Việt translates the ribbon at once and survives a restart', async () => {
  await openTab('Options')
  await ribbonButton(page, /^Language/).click()
  await page.getByRole('menuitemradio', { name: 'Tiếng Việt' }).click()
  await expect(page.getByRole('tab', { name: 'Tệp', exact: true })).toBeVisible()
  await expect(page.getByRole('tab', { name: 'Trang chủ', exact: true })).toBeVisible()
  await expect(page.locator('html')).toHaveAttribute('lang', 'vi')
  await expect.poll(() => saved()['language']).toBe('vi')

  await app?.close()
  const again = await launchApp([], userData)
  app = again.app
  page = again.page
  // No flash: the language is right at the first paint, before any click.
  await expect(page.locator('html')).toHaveAttribute('lang', 'vi')
  await expect(page.getByRole('tab', { name: 'Tệp', exact: true })).toBeVisible()
})

test('the sandboxed preload hands the saved settings to the first paint', async () => {
  await app?.close()
  const launched = await launchApp([], undefined, { language: 'vi', theme: 'dark' })
  app = launched.app
  page = launched.page
  userData = launched.userData
  await expect(page.getByRole('tab', { name: 'Tệp', exact: true })).toBeVisible()
  await expect(page.locator('html')).toHaveAttribute('data-theme', 'dark')
})

test('Dark sets data-theme, the saved setting and the native theme', async () => {
  await openTab('Options')
  await ribbonButton(page, /^User Interface/).click()
  await page.getByRole('menuitemradio', { name: 'Dark' }).click()
  await expect(page.locator('html')).toHaveAttribute('data-theme', 'dark')
  await expect.poll(() => saved()['theme']).toBe('dark')
  expect(await app?.evaluate(({ nativeTheme }) => nativeTheme.themeSource)).toBe('dark')
  await ribbonButton(page, /^User Interface/).click()
  await page.getByRole('menuitemradio', { name: 'Use Windows setting' }).click()
  await expect(page.locator('html')).not.toHaveAttribute('data-theme', /.+/)
})

test('Touch density makes tree rows taller', async () => {
  fixture = createScanFixture()
  await scanFolder(app as ElectronApplication, page, fixture.root)
  const row = page.getByRole('treegrid').getByRole('row').nth(1)
  await expect(row).toHaveCSS('height', '30px')
  await openTab('Options')
  await ribbonButton(page, /^User Interface/).click()
  await page.getByRole('menuitemradio', { name: 'Touch' }).click()
  await expect(row).toHaveCSS('height', '40px')
})

test('Recent scans lists the scanned folder and Clear list empties it', async () => {
  fixture = createScanFixture()
  await scanFolder(app as ElectronApplication, page, fixture.root)
  await openTab('File')
  await ribbonButton(page, /^Recent scans/).click()
  const menu = page.getByRole('menu', { name: 'Recent scans' })
  await expect(menu.getByRole('menuitem', { name: fixture.root })).toBeVisible()
  await menu.getByRole('menuitem', { name: 'Clear list' }).click()
  await ribbonButton(page, /^Recent scans/).click()
  await expect(
    page.getByRole('menu', { name: 'Recent scans' }).getByRole('menuitem', { name: '(none)' }),
  ).toBeVisible()
})

test('Tooltips off removes the hover tips but not the names', async () => {
  await expect(ribbonButton(page, 'Stop')).toHaveAttribute('title', /.+/)
  await openTab('Options')
  await page.getByRole('button', { name: /^Tooltips/ }).click()
  await page.getByRole('menuitemcheckbox', { name: 'Hints on buttons and commands' }).click()
  await expect.poll(() => saved()['tooltips']).toBe(false)
  await openTab('Home')
  await expect(ribbonButton(page, 'Stop')).not.toHaveAttribute('title')
})

test('Details on a tree row can be switched off from the Tooltips menu', async () => {
  fixture = createScanFixture()
  await scanFolder(app as ElectronApplication, page, fixture.root)
  const row = page.getByRole('treegrid').getByRole('row').nth(1)
  await expect(row).toHaveAttribute('title', /Allocated: .* bytes/)
  await openTab('Options')
  await page.getByRole('button', { name: /^Tooltips/ }).click()
  await page.getByRole('menuitemcheckbox', { name: 'Details of a folder, file or block' }).click()
  await expect.poll(() => saved()['tooltipDetails']).toBe(false)
  await expect(row).not.toHaveAttribute('title')
})

test('collapsing the ribbon gives the tree the room, a tab opens it over the content', async () => {
  const tree = page.getByRole('treegrid', { name: 'Folder tree' })
  const before = (await tree.boundingBox())!.y
  await page.getByRole('button', { name: 'Collapse the ribbon (Ctrl+F1)' }).click()
  await expect(page.getByRole('toolbar', { name: /commands$/ })).toHaveCount(0)
  await expect.poll(() => saved()['ribbonCollapsed']).toBe(true)
  expect((await tree.boundingBox())!.y).toBeLessThan(before - 40)
  // A tab opens it over the content without moving the tree.
  const collapsedY = (await tree.boundingBox())!.y
  await page.getByRole('tab', { name: 'Options', exact: true }).click()
  await expect(page.getByRole('toolbar', { name: /commands$/ })).toBeVisible()
  expect((await tree.boundingBox())!.y).toBe(collapsedY)
  await page.keyboard.press('Escape')
  await expect(page.getByRole('toolbar', { name: /commands$/ })).toHaveCount(0)
  await page.keyboard.press('Control+F1')
  await expect(page.getByRole('toolbar', { name: /commands$/ })).toBeVisible()
  await expect.poll(() => saved()['ribbonCollapsed']).toBe(false)
})

const LANGUAGES = {
  en: {
    tab: 'Options',
    boxes: [
      'Show StorageIQ in Explorer’s context menu',
      'Always start StorageIQ as administrator',
      'Check for updates automatically',
    ],
  },
  vi: {
    tab: 'Tùy chọn',
    boxes: [
      'Hiển thị StorageIQ trong menu chuột phải của Explorer',
      'Luôn khởi động StorageIQ với quyền quản trị viên',
      'Tự động kiểm tra cập nhật',
    ],
  },
} as const

for (const language of ['en', 'vi'] as const) {
  for (const density of ['compact', 'normal', 'touch'] as const) {
    test(`the Options tab fits the ribbon at the minimum window width (${language}, ${density})`, async () => {
      await app?.close()
      const launched = await launchApp([], undefined, { language, density })
      app = launched.app
      page = launched.page
      await app.evaluate(({ BrowserWindow }) => BrowserWindow.getAllWindows()[0]?.setSize(960, 700))
      await openTab(LANGUAGES[language].tab)
      const panel = page.getByRole('tabpanel', { name: LANGUAGES[language].tab })
      const box = await panel.boundingBox()
      for (const name of LANGUAGES[language].boxes) {
        const checkbox = page.getByRole('checkbox', { name })
        await expect(checkbox).toBeVisible()
        const inner = await checkbox.boundingBox()
        expect(inner && box && inner.y + inner.height <= box.y + box.height).toBe(true)
        expect(inner && box && inner.x + inner.width <= box.x + box.width).toBe(true)
        // The note the checkbox points to shows in full: line-clamp must not cut it.
        const note = await checkbox.evaluate((el) => {
          const p = el.ownerDocument.getElementById(
            (el.getAttribute('aria-describedby') ?? '').split(' ')[0] ?? '',
          )
          return (
            p && {
              scroll: p.scrollHeight,
              client: p.clientHeight,
              bottom: p.getBoundingClientRect().bottom,
            }
          )
        })
        expect(note).not.toBeNull()
        expect(note && note.scroll <= note.client + 1).toBe(true)
        expect(note && box && note.bottom <= box.y + box.height).toBe(true)
      }
      // The note the admin column shows once ticked fits on one line too (it cannot be ticked unpackaged).
      const dict = language === 'en' ? en : vi
      {
        const fit = await page
          .getByRole('checkbox', { name: LANGUAGES[language].boxes[1] })
          .evaluate((el, value) => {
            const p = el.ownerDocument.getElementById(
              (el.getAttribute('aria-describedby') ?? '').split(' ')[0] ?? '',
            )
            if (!p) return null
            p.textContent = value
            return p.scrollHeight <= p.clientHeight + 1
          }, dict.options.admin.noteOn)
        expect(fit, dict.options.admin.noteOn).toBe(true)
      }
      // Nothing is clipped inside the ribbon panel.
      const clipped = await panel.evaluate(
        (el) => el.scrollWidth > el.clientWidth || el.scrollHeight > el.clientHeight,
      )
      expect(clipped).toBe(false)
    })
  }
}
