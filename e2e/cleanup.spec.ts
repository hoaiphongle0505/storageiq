import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import { type ElectronApplication, expect, type Page, test } from '@playwright/test'
import { launchApp } from './support/launch'
import { scanFolder } from './support/workspace'

let app: ElectronApplication | undefined
let page: Page
let root = ''

const put = (relative: string, bytes: number) => {
  const file = path.join(root, relative)
  mkdirSync(path.dirname(file), { recursive: true })
  writeFileSync(file, Buffer.alloc(bytes, 1))
}

test.beforeEach(async () => {
  root = mkdtempSync(path.join(os.tmpdir(), 'storageiq-cleanup-'))
  put(path.join('web', 'node_modules', 'lib', 'index.js'), 60_000)
  put(path.join('web', 'package.json'), 100)
  put(path.join('dotnet', 'App.csproj'), 100)
  put(path.join('dotnet', 'bin', 'App.dll'), 40_000)
  put(path.join('tools', 'bin', 'tool.exe'), 30_000)
  put(path.join('Users', 'Ann', 'AppData', 'Local', 'Temp', 'junk.tmp'), 80_000)
  const launched = await launchApp()
  app = launched.app
  page = launched.page
})
test.afterEach(async () => {
  await app?.close()
  app = undefined
  rmSync(root, { recursive: true, force: true })
})

test('the Cleanup tab lists the known folders, and only where they really are known', async () => {
  await scanFolder(app!, page, root)
  await page.getByRole('tab', { name: 'Cleanup' }).click()
  const table = page.getByRole('table', { name: /clean up/ })
  await expect(table.getByRole('rowheader', { name: /Temp$/ })).toBeVisible()
  await expect(table.getByRole('rowheader', { name: /node_modules/ })).toBeVisible()
  // bin beside a .csproj is a build folder; the plain tools\bin is not listed.
  await expect(table.getByRole('rowheader', { name: /bin$/ })).toHaveCount(1)
  await expect(page.getByText(/Safe to clean up: /).first()).toBeVisible()
  await page.screenshot({ path: process.env.CLEANUP_SHOT ?? 'test-results/cleanup.png' })
})
