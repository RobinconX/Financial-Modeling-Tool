// @vitest-environment jsdom

import { act, createElement, useState } from 'react'
import { createRoot, type Root } from 'react-dom/client'
import { afterEach, describe, expect, it } from 'vitest'
import { PortfolioTradeDrawer } from '../../src/components/portfolio/PortfolioTradeDrawer'
import { newPortfolio } from '../../src/lib/portfolio'
import { newPortfolioTrade } from '../../src/lib/portfolioTrades'

;(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT =
  true

function setNativeInputValue(el: HTMLInputElement, value: string) {
  const setter = Object.getOwnPropertyDescriptor(
    window.HTMLInputElement.prototype,
    'value',
  )?.set
  setter?.call(el, value)
  el.dispatchEvent(new Event('input', { bubbles: true }))
}

function parentWithRerenderingPortfolio(props: {
  entry: 'positions' | 'performance'
}) {
  const portfolio = newPortfolio('Test book')
  portfolio.holdings = [
    {
      id: 'h1',
      symbol: 'AAPL',
      sharesHeld: 10,
      scenarioId: null,
      basis: 'easy',
      yearOverrides: [],
      manualCurrentPrice: null,
    },
  ]
  const draft = newPortfolioTrade(portfolio.id, {
    symbol: 'AAPL',
    holdingId: 'h1',
  })

  return function Harness() {
    const [generation, setGeneration] = useState(0)
    const unstablePortfolio = {
      ...portfolio,
      name: `Test book ${generation}`,
    }
    const unstableQuotes: Record<string, 'USD'> = { AAPL: 'USD' }

    return createElement(
      'div',
      null,
      createElement('button', {
        type: 'button',
        'data-testid': 'parent-rerender',
        onClick: () => setGeneration((g) => g + 1),
      }),
      createElement(PortfolioTradeDrawer, {
        open: true,
        draft,
        flowDraft: null,
        logKind: 'equity',
        onLogKindChange: () => {},
        portfolio: unstablePortfolio,
        scenarios: [],
        bookTrades: [],
        historyBySymbol: {},
        quoteCurrencyBySymbol:
          props.entry === 'performance' ? unstableQuotes : {},
        onClose: () => {},
        onSave: () => true,
        onSaveFlow: () => false,
      }),
    )
  }
}

describe('PortfolioTradeDrawer form stability', () => {
  let host: HTMLDivElement
  let root: Root

  afterEach(() => {
    root?.unmount()
    host?.remove()
  })

  async function renderHarness(entry: 'positions' | 'performance') {
    host = document.createElement('div')
    document.body.appendChild(host)
    root = createRoot(host)
    await act(async () => {
      root.render(createElement(parentWithRerenderingPortfolio({ entry })))
    })
    return host
  }

  it('positions entry: side, ticker, shares, price, date, apply checkbox survive parent re-renders', async () => {
    const el = await renderHarness('positions')
    const symbolInput = el.querySelector(
      'input[placeholder="e.g. AAPL"]',
    ) as HTMLInputElement
    const dateInput = el.querySelector('input[type="date"]') as HTMLInputElement
    const numberInputs = el.querySelectorAll('input[inputmode="decimal"].tabular-nums')
    const sharesInput = numberInputs[0] as HTMLInputElement
    const priceInput = numberInputs[1] as HTMLInputElement
    const sellBtn = el.querySelector(
      '[data-testid="trade-drawer-side-sell"]',
    ) as HTMLButtonElement
    const applyCheck = el.querySelector(
      '[data-testid="trade-drawer-apply-portfolio"]',
    ) as HTMLInputElement

    await act(async () => {
      setNativeInputValue(symbolInput, 'MSFT')
      setNativeInputValue(dateInput, '2026-03-20')
      setNativeInputValue(sharesInput, '42')
      setNativeInputValue(priceInput, '123.45')
      sellBtn.click()
      applyCheck.click()
    })

    expect(symbolInput.value).toBe('MSFT')
    expect(dateInput.value).toBe('2026-03-20')
    expect(sharesInput.value).toBe('42')
    expect(priceInput.value).toBe('123.45')
    expect(sellBtn.className).toContain('red-500')
    expect(applyCheck.checked).toBe(false)

    await act(async () => {
      ;(el.querySelector('[data-testid="parent-rerender"]') as HTMLButtonElement).click()
    })

    expect(symbolInput.value).toBe('MSFT')
    expect(dateInput.value).toBe('2026-03-20')
    expect(sharesInput.value).toBe('42')
    expect(priceInput.value).toBe('123.45')
    expect(sellBtn.className).toContain('red-500')
    expect(applyCheck.checked).toBe(false)
  })

  it('performance entry: fields survive re-renders when quoteCurrency map is unstable', async () => {
    const el = await renderHarness('performance')
    const symbolInput = el.querySelector(
      'input[placeholder="e.g. AAPL"]',
    ) as HTMLInputElement
    const sellBtn = el.querySelector(
      '[data-testid="trade-drawer-side-sell"]',
    ) as HTMLButtonElement

    await act(async () => {
      setNativeInputValue(symbolInput, 'TSLA')
      sellBtn.click()
    })

    for (let i = 0; i < 3; i++) {
      await act(async () => {
        ;(el.querySelector('[data-testid="parent-rerender"]') as HTMLButtonElement).click()
      })
    }

    expect(symbolInput.value).toBe('TSLA')
    expect(sellBtn.className).toContain('red-500')
  })
})