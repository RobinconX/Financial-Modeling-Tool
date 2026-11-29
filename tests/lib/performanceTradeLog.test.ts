import { describe, expect, it } from 'vitest'
import { buildPerformanceLogRows } from '../../src/lib/performanceTradeLog'
import type { PortfolioExternalCashFlow, PortfolioTrade } from '../../src/types'
import type { PerfDisplayContext } from '../../src/lib/portfolioTradeFx'

const perfCtx: PerfDisplayContext = {
  displayCurrency: 'USD',
  usdToChf: null,
  quoteCurrencyBySymbol: {},
}

describe('buildPerformanceLogRows', () => {
  const trade: PortfolioTrade = {
    id: 't1',
    portfolioId: 'p1',
    symbol: 'AAPL',
    side: 'buy',
    tradeDate: '2024-03-01',
    shares: 10,
    price: 100,
    currency: 'USD',
  }
  const deposit: PortfolioExternalCashFlow = {
    id: 'w1',
    portfolioId: 'p1',
    flowDate: '2024-02-15',
    amount: 5000,
    direction: 'deposit',
    currency: 'USD',
    note: 'Initial',
  }

  it('interleaves wires with trades by date (newest first)', () => {
    const rows = buildPerformanceLogRows([trade], [deposit], perfCtx)
    expect(rows).toHaveLength(2)
    expect(rows[0]!.sortDate).toBe('2024-03-01')
    expect(rows[1]!.kind).toBe('wire')
  })

  it('does not include implied top-ups (only explicit wire flows)', () => {
    const rows = buildPerformanceLogRows([], [deposit], perfCtx)
    expect(rows.every((r) => r.kind === 'wire')).toBe(true)
    expect(rows[0]!.kind === 'wire' && rows[0]!.flow.id).toBe('w1')
  })
})