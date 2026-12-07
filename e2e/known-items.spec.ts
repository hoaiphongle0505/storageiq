import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import { type ElectronApplication, expect, type Page, test } from '@playwright/test'
import { launchApp } from './support/launch'
import { scanFolder, treeRow } from './support/workspace'

let app: ElectronApplication | undefined
let page: Page
let root = ''

test.beforeEach(async () => {
  root = mkdtempSync(path.join(os.tmpdir(), 'storageiq-known-'))
  for (const [folder, bytes] of [
    ['WinSxS', 40_000],
    ['Photos', 30_000],
    ['.git', 20_000],
  ] as const) {
    mkdirSync(path.join(root, folder))
    writeFileSync(path.join(root, folder, 'data.bin'), Buffer.alloc(bytes, 1))
  }
  writeFileSync(path.join(root, 'hiberfil.sys'), Buffer.alloc(50_000, 1))
  const launched = await launchApp()
  app = launched.app
  page = launched.page
})
test.afterEach(async () => {
  await app?.close()
  app = undefined
  rmSync(root, { recursive: true, force: true })
})

test('a well-known folder carries a mark that says how careful to be, and others do not', async () => {
  await scanFolder(app!, page, root)
  await expect(treeRow(page, 'WinSxS').getByRole('img', { name: 'Be careful' })).toBeVisible()
  await expect(
    treeRow(page, '.git').getByRole('img', { name: 'Do not delete by hand' }),
  ).toBeVisible()
  await expect(treeRow(page, 'Photos').getByRole('img')).toHaveCount(0)
  await page.screenshot({ path: process.env.KNOWN_SHOT ?? 'test-results/known-items.png' })
})
