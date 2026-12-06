// @vitest-environment jsdom

import { act, createElement } from 'react'
import { createRoot, type Root } from 'react-dom/client'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { TradeLogSectionHeader } from '../../src/components/portfolio/PortfolioPerformancePanel'

function countButtonsInsideButtons(root: ParentNode): number {
  let nested = 0
  root.querySelectorAll('button').forEach((btn) => {
    const ancestorButton = btn.parentElement?.closest('button')
    if (ancestorButton) nested++
  })
  return nested
}

describe('TradeLogSectionHeader', () => {
  let host: HTMLDivElement
  let root: Root

  afterEach(() => {
    root?.unmount()
    host?.remove()
  })

  function renderHeader(
    props: Partial<Parameters<typeof TradeLogSectionHeader>[0]> = {},
  ) {
    const onToggle = vi.fn()
    const onFilterChange = vi.fn()
    host = document.createElement('div')
    document.body.appendChild(host)
    root = createRoot(host)
    act(() => {
      root.render(
        createElement(TradeLogSectionHeader, {
          tradeLogOpen: false,
          onToggle,
          filteredCount: 8,
          tradeLogKindFilter: 'all',
          onFilterChange,
          ...props,
        }),
      )
    })
    return { onToggle, onFilterChange }
  }

  it('renders collapse and filter chips without nested buttons', () => {
    renderHeader()
    expect(host.querySelectorAll('button').length).toBe(5)
    expect(countButtonsInsideButtons(host)).toBe(0)
    expect(host.querySelector('[aria-label="Trade log filter"]')).not.toBeNull()
    expect(host.querySelector('[data-testid="trade-log-filtered-count"]')?.textContent).toBe(
      '(8)',
    )
  })

  it('shows (0) for an active filter with no rows', () => {
    renderHeader({ filteredCount: 0, tradeLogKindFilter: 'wires' })
    expect(host.querySelector('[data-testid="trade-log-filtered-count"]')?.textContent).toBe(
      '(0)',
    )
  })

  it('changes filter without toggling collapse', () => {
    const { onToggle, onFilterChange } = renderHeader({ tradeLogOpen: false })
    const equities = host.querySelector(
      '[data-testid="trade-log-filter-equities"]',
    ) as HTMLButtonElement
    act(() => {
      equities.click()
    })
    expect(onFilterChange).toHaveBeenCalledWith('equities')
    expect(onToggle).not.toHaveBeenCalled()
    expect(host.querySelector('[data-testid="trade-log-collapse"]')?.getAttribute('aria-expanded')).toBe(
      'false',
    )
  })

  it('toggles collapse from the title control only', () => {
    const { onToggle, onFilterChange } = renderHeader({ tradeLogOpen: false })
    const collapse = host.querySelector('[data-testid="trade-log-collapse"]') as HTMLButtonElement
    act(() => {
      collapse.click()
    })
    expect(onToggle).toHaveBeenCalledTimes(1)
    expect(onFilterChange).not.toHaveBeenCalled()
  })
})