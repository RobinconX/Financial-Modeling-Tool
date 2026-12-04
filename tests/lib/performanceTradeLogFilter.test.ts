import { describe, expect, it } from 'vitest'
import {
  buildFilteredPerformanceLogRows,
  buildPerformanceLogRows,
  externalFlowsForPerformanceScope,
} from '../../src/lib/performanceTradeLog'
import type { PortfolioExternalCashFlow, PortfolioTrade } from '../../src/types'
import type { PerfDisplayContext } from '../../src/lib/portfolioTradeFx'

const perfCtx: PerfDisplayContext = {
  displayCurrency: 'USD',
  usdToChf: null,
  quoteCurrencyBySymbol: {},
}

const equity: PortfolioTrade = {
  id: 'e1',
  portfolioId: 'p1',
  symbol: 'AAPL',
  side: 'buy',
  tradeDate: '2024-02-01',
  shares: 10,
  price: 100,
  currency: 'USD',
}

const option: PortfolioTrade = {
  ...equity,
  id: 'o1',
  symbol: 'AAPL240216C00180000',
  instrument: 'option',
  tradeDate: '2024-02-02',
}

const wire: PortfolioExternalCashFlow = {
  id: 'w1',
  portfolioId: 'p1',
  flowDate: '2024-01-15',
  amount: 5000,
  direction: 'deposit',
  currency: 'USD',
}

describe('buildFilteredPerformanceLogRows', () => {
  it('filters wires only on whole book', () => {
    const rows = buildFilteredPerformanceLogRows(
      'wires',
      [equity],
      [equity, option],
      [wire],
      null,
      perfCtx,
    )
    expect(rows.every((r) => r.kind === 'wire')).toBe(true)
    expect(rows).toHaveLength(1)
  })

  it('hides wires in ticker scope for Wires filter', () => {
    const rows = buildFilteredPerformanceLogRows(
      'wires',
      [equity],
      [equity, option],
      [wire],
      'AAPL',
      perfCtx,
    )
    expect(rows).toHaveLength(0)
  })

  it('externalFlowsForPerformanceScope strips book wires when scoped', () => {
    expect(externalFlowsForPerformanceScope([wire], 'AAPL')).toEqual([])
    expect(externalFlowsForPerformanceScope([wire], null)).toEqual([wire])
  })

  it('hides wires in ticker scope for All', () => {
    const rows = buildFilteredPerformanceLogRows(
      'all',
      [equity],
      [equity, option],
      [wire],
      'AAPL',
      perfCtx,
    )
    expect(rows.some((r) => r.kind === 'wire')).toBe(false)
    expect(rows).toHaveLength(1)
  })

  it('options filter is book-wide', () => {
    const rows = buildFilteredPerformanceLogRows(
      'options',
      [equity],
      [equity, option],
      [wire],
      'AAPL',
      perfCtx,
    )
    expect(rows).toHaveLength(1)
    expect(rows[0]!.kind).toBe('trade')
    expect(rows[0]!.kind === 'trade' && rows[0]!.trade.instrument).toBe('option')
  })

  it('implied top-ups are never in the log (only explicit wires)', () => {
    const rows = buildPerformanceLogRows([], [wire], perfCtx)
    expect(rows).toHaveLength(1)
    expect(rows[0]!.kind).toBe('wire')
  })
})