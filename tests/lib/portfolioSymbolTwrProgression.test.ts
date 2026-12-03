import { describe, expect, it } from 'vitest'
import type { PortfolioExternalCashFlow, PortfolioTrade } from '../../src/types'
import type { PerfDisplayContext } from '../../src/lib/portfolioTradeFx'
import { newPortfolio } from '../../src/lib/portfolio'
import {
  computeBookTimeWeightedReturn,
  computeEquitySymbolTimeWeightedReturn,
  symbolTwrIncludesBookWires,
} from '../../src/lib/portfolioReturnProgression'

const portfolio = { ...newPortfolio('Test'), id: 'p1', currentCash: 0 }
const perfCtx: PerfDisplayContext = {
  displayCurrency: 'USD',
  usdToChf: null,
  quoteCurrencyBySymbol: {},
}

function buy(sym: string, date: string, shares: number, price: number): PortfolioTrade {
  return {
    id: `${sym}-${date}-${shares}`,
    portfolioId: 'p1',
    symbol: sym,
    side: 'buy',
    tradeDate: date,
    shares,
    price,
    currency: 'USD',
  }
}

const deposit: PortfolioExternalCashFlow = {
  id: 'f1',
  portfolioId: 'p1',
  flowDate: '2024-01-02',
  amount: 1000,
  direction: 'deposit',
  currency: 'USD',
}

describe('symbolTwrIncludesBookWires', () => {
  it('attaches wires only for sole equity on whole book', () => {
    expect(symbolTwrIncludesBookWires(1, null, true)).toBe(true)
    expect(symbolTwrIncludesBookWires(2, null, true)).toBe(false)
    expect(symbolTwrIncludesBookWires(1, 'AAPL', true)).toBe(false)
    expect(symbolTwrIncludesBookWires(1, null, false)).toBe(false)
  })
})

describe('computeEquitySymbolTimeWeightedReturn', () => {
  const histories = {
    AAPL: [
      { date: '2024-01-02', close: 100 },
      { date: '2024-01-03', close: 110 },
    ],
    MSFT: [
      { date: '2024-01-02', close: 200 },
      { date: '2024-01-03', close: 220 },
    ],
  }
  const base = {
    portfolio,
    scenarios: [],
    historiesBySymbol: histories,
    asOfDate: '2024-01-03',
    perfCtx,
  }

  it('matches whole-book chart TWR for sole equity with wires', () => {
    const trades = [buy('AAPL', '2024-01-02', 10, 100)]
    const bookTwr = computeBookTimeWeightedReturn({
      ...base,
      trades,
      externalFlows: [deposit],
    })
    const rowTwr = computeEquitySymbolTimeWeightedReturn(
      'AAPL',
      trades,
      base,
      [deposit],
      { equitySymbolCount: 1, performanceScopeSymbol: null },
    )
    expect(rowTwr.status).toBe('ok')
    expect(rowTwr.twr).toBeCloseTo(bookTwr.twr!, 6)
    expect(bookTwr.twr).toBeCloseTo(0.1, 3)
  })

  it('does not apply book wires when multiple equities', () => {
    const trades = [buy('AAPL', '2024-01-02', 10, 100), buy('MSFT', '2024-01-02', 5, 200)]
    const aaplRow = computeEquitySymbolTimeWeightedReturn(
      'AAPL',
      trades,
      base,
      [deposit],
      { equitySymbolCount: 2, performanceScopeSymbol: null },
    )
    const tradeCashOnly = computeBookTimeWeightedReturn({
      ...base,
      trades: trades.filter((t) => t.symbol === 'AAPL'),
      externalFlows: [],
    })
    expect(symbolTwrIncludesBookWires(2, null, true)).toBe(false)
    expect(aaplRow.twr).toBeCloseTo(tradeCashOnly.twr!, 6)
  })

  it('ignores book wires in single-ticker scope', () => {
    const trades = [buy('AAPL', '2024-01-02', 10, 100)]
    const scoped = computeEquitySymbolTimeWeightedReturn(
      'AAPL',
      trades,
      base,
      [deposit],
      { equitySymbolCount: 1, performanceScopeSymbol: 'AAPL' },
    )
    const noWires = computeEquitySymbolTimeWeightedReturn(
      'AAPL',
      trades,
      base,
      [],
      { equitySymbolCount: 1, performanceScopeSymbol: 'AAPL' },
    )
    expect(scoped.twr).toBeCloseTo(noWires.twr!, 6)
  })
})