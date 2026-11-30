// @vitest-environment jsdom
import { act, screen } from '@testing-library/react'
import { expect, it } from 'vitest'
import { createVietnameseApi } from '../test/fake-api'
import { renderWithStores } from '../test/render'
import { LaunchScanDialog } from './LaunchScanDialog'

it('asks in Vietnamese before replacing a running scan', () => {
  const { workspace } = renderWithStores(<LaunchScanDialog />, createVietnameseApi())
  act(() => workspace.setState({ pendingLaunchScan: 'E:\\Games\\', target: 'D:\\' }))
  expect(screen.getByRole('dialog', { name: 'Quét thư mục khác?' })).toBeInTheDocument()
  expect(screen.getByRole('button', { name: 'Quét Games' })).toBeInTheDocument()
  expect(screen.getByRole('button', { name: 'Giữ lần quét hiện tại' })).toBeInTheDocument()
})
