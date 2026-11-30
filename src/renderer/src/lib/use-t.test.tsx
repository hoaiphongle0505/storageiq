// @vitest-environment jsdom
import { act, screen } from '@testing-library/react'
import { describe, expect, it } from 'vitest'
import { renderWithStores } from '../test/render'
import { useT } from './use-t'

function Probe() {
  return <p>{useT().fmt.files('3')}</p>
}

describe('useT', () => {
  it('follows the store language without a reload', async () => {
    const { workspace } = renderWithStores(<Probe />)
    expect(screen.getByText('3 files')).toBeInTheDocument()
    await act(async () => {
      await workspace.getState().changeSetting({ key: 'language', value: 'vi' })
    })
    expect(screen.getByText('3 tệp')).toBeInTheDocument()
  })
})
