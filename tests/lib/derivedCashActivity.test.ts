import { describe, expect, it } from 'vitest'
import {
  derivedSettlementCashToday,
  computeDerivedCashReconciliation,
} from '../../src/lib/portfolioDerivedCash'
import { externalCfByDate } from '../../src/lib/portfolioExternalCash'
import type { PortfolioExternalCashFlow, PortfolioTrade } from '../../src/types'
import type { PerfDisplayContext } from '../../src/lib/portfolioTradeFx'
import { buildFullReturnProgression } from '../../src/lib/portfolioReturnProgression'
import { newPortfolio } from '../../src/lib/portfolio'

const perfCtx: PerfDisplayContext = {
  displayCurrency: 'USD',
  usdToChf: null,
  quoteCurrencyBySymbol: {},
}

describe('derivedSettlementCashToday', () => {
  it('seeds pre-first-trade wires like the Value progression', () => {
    const trades: PortfolioTrade[] = [
      {
        id: 't1',
        portfolioId: 'p1',
        symbol: 'AAPL',
        side: 'buy',
        tradeDate: '2024-03-01',
        shares: 10,
        price: 100,
        currency: 'USD',
      },
    ]
    const wires: PortfolioExternalCashFlow[] = [
      {
        id: 'w1',
        portfolioId: 'p1',
        flowDate: '2024-01-15',
        amount: 5000,
        direction: 'deposit',
        currency: 'USD',
      },
    ]
    const portfolio = { ...newPortfolio('T'), id: 'p1' }
    const histories = { AAPL: [{ date: '2024-03-01', close: 100 }] }
    const prog = buildFullReturnProgression({
      trades,
      portfolio,
      scenarios: [],
      historiesBySymbol: histories,
      asOfDate: '2024-03-01',
      perfCtx,
      externalFlows: wires,
    })
    const last = prog.points.at(-1)!
    const cash = derivedSettlementCashToday(trades, '2024-03-01', wires, perfCtx)
    expect(cash).toBeCloseTo(4000, 4)
    const opening = 0
    expect(last.valueChartNav! - last.positionsNav!).toBeCloseTo(cash + opening, 4)
  })

  it('wires-only books use walked cash from first wire date', () => {
    const wires: PortfolioExternalCashFlow[] = [
      {
        id: 'w1',
        portfolioId: 'p1',
        flowDate: '2024-01-10',
        amount: 2000,
        direction: 'deposit',
        currency: 'USD',
      },
    ]
    const byDate = externalCfByDate(wires, perfCtx)
    const recon = computeDerivedCashReconciliation([], '2024-01-10', byDate, perfCtx, undefined, wires)
    expect(recon.derivedCashToday).toBe(2000)
  })
})