import { describe, expect, it } from 'vitest'
import {
  portfolioChartNowDisplayValue,
  portfolioNowUsd,
} from '../../src/lib/portfolio'
import { buildFullReturnProgression } from '../../src/lib/portfolioReturnProgression'
import {
  chartPortfolioValueMoney,
} from '../../src/components/portfolio/PortfolioReturnChart'
import type { PortfolioExternalCashFlow, PortfolioTrade } from '../../src/types'
import type { PerfDisplayContext } from '../../src/lib/portfolioTradeFx'
import { newPortfolio } from '../../src/lib/portfolio'

const perfCtx: PerfDisplayContext = {
  displayCurrency: 'USD',
  usdToChf: null,
  quoteCurrencyBySymbol: {},
}

describe('Performance Value vs Chart Now', () => {
  it('matches chart Now on the live day when chart alignment is applied', () => {
    const portfolio = {
      ...newPortfolio('Align'),
      id: 'p1',
      currentCash: 0,
      deposits: [{ id: 'd1', year: 2024, amount: 5000, isOpening: true }],
      holdings: [
        {
          id: 'h1',
          symbol: 'AAPL',
          sharesHeld: 50,
          scenarioId: null,
          basis: 'easy' as const,
          yearOverrides: [],
          manualOnly: true,
          manualCurrentPrice: 100,
        },
      ],
    }
    const trades: PortfolioTrade[] = [
      {
        id: 'b1',
        portfolioId: 'p1',
        symbol: 'AAPL',
        side: 'buy',
        tradeDate: '2024-01-10',
        shares: 50,
        price: 100,
        currency: 'USD',
      },
      {
        id: 's1',
        portfolioId: 'p1',
        symbol: 'AAPL',
        side: 'sell',
        tradeDate: '2024-02-01',
        shares: 10,
        price: 105,
        currency: 'USD',
      },
    ]
    const wires: PortfolioExternalCashFlow[] = [
      {
        id: 'w1',
        portfolioId: 'p1',
        flowDate: '2024-01-05',
        amount: 3000,
        direction: 'deposit',
        currency: 'USD',
      },
    ]
    const histories = {
      AAPL: [
        { date: '2024-01-10', close: 100 },
        { date: '2024-02-01', close: 105 },
        { date: '2024-03-05', close: 110 },
      ],
    }
    const asOf = '2024-03-05'
    const r = buildFullReturnProgression({
      trades,
      portfolio,
      scenarios: [],
      historiesBySymbol: histories,
      asOfDate: asOf,
      perfCtx,
      externalFlows: wires,
    })
    const chartNow = portfolioChartNowDisplayValue(portfolio, [], 'USD', null, 2024)
    expect(portfolioNowUsd(portfolio, [], 2024)).toBe(10_000)
    expect(chartNow).toBe(10_000)
    const last = r.points.at(-1)!
    expect(last.date).toBe(asOf)
    expect(last.fullNavEod).not.toBeCloseTo(chartNow, 0)
    expect(
      chartPortfolioValueMoney(last, { liveDay: asOf, chartNowValue: chartNow }),
    ).toBeCloseTo(chartNow, 4)
  })
})