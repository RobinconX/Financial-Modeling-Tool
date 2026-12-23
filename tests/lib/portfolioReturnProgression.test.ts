import { describe, expect, it } from 'vitest'
import {
  buildFullReturnProgression,
  computeBookTimeWeightedReturn,
  portfolioPositionsValueOnDate,
} from '../../src/lib/portfolioReturnProgression'
import type {
  PortfolioExternalCashFlow,
  PortfolioTrade,
  SavedPortfolio,
  SavedScenario,
} from '../../src/types'
import type { PerfDisplayContext } from '../../src/lib/portfolioTradeFx'
import { newPortfolio } from '../../src/lib/portfolio'

const portfolio = { ...newPortfolio('Test'), id: 'p1', currentCash: 50_000 }

const scenarios: SavedScenario[] = []

const perfCtx: PerfDisplayContext = {
  displayCurrency: 'USD',
  usdToChf: null,
  quoteCurrencyBySymbol: {},
}

function buy(
  sym: string,
  date: string,
  shares: number,
  price: number,
): PortfolioTrade {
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

describe('buildFullReturnProgression', () => {
  it('links TWR with price appreciation and aligns snapshot scalar', () => {
    const trades = [buy('AAPL', '2024-01-02', 10, 100)]
    const histories = {
      AAPL: [
        { date: '2024-01-02', close: 100 },
        { date: '2024-01-03', close: 110 },
      ],
    }
    const r = buildFullReturnProgression({
      trades,
      portfolio,
      scenarios,
      historiesBySymbol: histories,
      asOfDate: '2024-01-03',
      perfCtx,
    })
    const last = r.points.at(-1)!
    expect(last.twrPct).not.toBeNull()
    expect(last.twrPct!).toBeCloseTo(0.1, 4)
    const scalar = computeBookTimeWeightedReturn({
      trades,
      portfolio,
      scenarios,
      historiesBySymbol: histories,
      asOfDate: '2024-01-03',
      perfCtx,
    })
    expect(scalar.twr).toBeCloseTo(last.twrPct!, 6)
  })

  it('does not spike TWR when adding shares at unchanged marks', () => {
    const trades = [
      buy('AAPL', '2024-01-02', 10, 100),
      buy('AAPL', '2024-01-03', 10, 100),
    ]
    const histories = {
      AAPL: [
        { date: '2024-01-02', close: 100 },
        { date: '2024-01-03', close: 100 },
        { date: '2024-01-04', close: 100 },
      ],
    }
    const r = buildFullReturnProgression({
      trades,
      portfolio,
      scenarios,
      historiesBySymbol: histories,
      asOfDate: '2024-01-03',
      perfCtx,
    })
    const day3 = r.points.find((p) => p.date === '2024-01-03')
    expect(day3?.twrPct).not.toBeNull()
    expect(day3!.twrPct!).toBeCloseTo(0, 4)
  })

  it('uses positions-only NAV excluding cash tab', () => {
    const trades = [buy('AAPL', '2024-01-02', 10, 100)]
    const histories = { AAPL: [{ date: '2024-01-02', close: 100 }] }
    const { value } = portfolioPositionsValueOnDate(
      trades,
      portfolio,
      scenarios,
      histories,
      '2024-01-02',
      perfCtx,
    )
    expect(value).toBeCloseTo(1000, 4)
  })

  it('records net invested capital on progression points', () => {
    const trades = [buy('AAPL', '2024-01-02', 10, 100)]
    const histories = {
      AAPL: [
        { date: '2024-01-02', close: 100 },
        { date: '2024-01-03', close: 110 },
      ],
    }
    const r = buildFullReturnProgression({
      trades,
      portfolio,
      scenarios,
      historiesBySymbol: histories,
      asOfDate: '2024-01-03',
      perfCtx,
    })
    expect(r.points.at(-1)?.netInvested).toBeCloseTo(1000, 4)
    expect(r.points.at(-1)?.positionsNav).toBeCloseTo(1100, 4)
  })

  it('net invested follows open cost basis after partial sells at a gain', () => {
    const trades = [
      buy('AAPL', '2024-01-02', 30, 100),
      {
        ...buy('AAPL', '2024-01-10', 10, 100),
        id: 'sell-1',
        side: 'sell' as const,
      },
      {
        ...buy('AAPL', '2024-01-20', 10, 100),
        id: 'sell-2',
        side: 'sell' as const,
      },
    ]
    const histories = {
      AAPL: [
        { date: '2024-01-02', close: 100 },
        { date: '2024-01-10', close: 150 },
        { date: '2024-01-20', close: 150 },
        { date: '2024-01-25', close: 150 },
      ],
    }
    const r = buildFullReturnProgression({
      trades,
      portfolio,
      scenarios,
      historiesBySymbol: histories,
      asOfDate: '2024-01-25',
      perfCtx,
    })
    const last = r.points.at(-1)!
    expect(last.netInvested).toBeGreaterThan(0)
    expect(last.netInvested).toBeCloseTo(1000, 4)
    expect(last.valueChartNav).not.toBeNull()
    expect(last.netInvested!).toBeLessThan(last.valueChartNav!)
  })

  it('past NAV follows history closes, not linked holding live quote', () => {
    const trades = [buy('AAPL', '2024-01-02', 10, 100)]
    const linkedBook: SavedPortfolio = {
      ...portfolio,
      holdings: [
        {
          id: 'h-aapl',
          symbol: 'AAPL',
          sharesHeld: 10,
          scenarioId: 'sc-aapl',
          basis: 'easy',
          yearOverrides: [],
          manualOnly: false,
          manualCurrentPrice: null,
        },
      ],
    }
    const linkedScenarios: SavedScenario[] = [
      {
        id: 'sc-aapl',
        name: 'AAPL',
        symbol: 'AAPL',
        companyName: 'Apple Inc.',
        currency: 'USD',
        currentPrice: 250,
        currentMarketCap: null,
        sharesOutstanding: null,
        instrumentType: 'EQUITY',
        mcapOverride: null,
        easyRows: [],
        advancedRows: [],
        createdAt: '2024-01-01T00:00:00.000Z',
        updatedAt: '2024-01-01T00:00:00.000Z',
      },
    ]
    const histories = {
      AAPL: [
        { date: '2024-01-02', close: 100 },
        { date: '2024-01-03', close: 105 },
      ],
    }
    const r = buildFullReturnProgression({
      trades,
      portfolio: linkedBook,
      scenarios: linkedScenarios,
      historiesBySymbol: histories,
      asOfDate: '2024-01-03',
      perfCtx,
    })
  const day2 = r.points.find((p) => p.date === '2024-01-02')
  const day3 = r.points.find((p) => p.date === '2024-01-03')
  expect(day2?.positionsNav).toBeCloseTo(1000, 4)
  expect(day3?.positionsNav).toBeCloseTo(1050, 4)
  expect(day3?.positionsNav).not.toBeCloseTo(2500, 4)
  })

  it('flags stale carried history older than seven days on past dates', () => {
    const trades = [buy('AAPL', '2024-01-02', 10, 100)]
    const histories = {
      AAPL: [{ date: '2024-01-02', close: 100 }],
    }
    const r = buildFullReturnProgression({
      trades,
      portfolio,
      scenarios,
      historiesBySymbol: histories,
      asOfDate: '2024-01-15',
      perfCtx,
    })
    expect(r.staleHistorySymbols).toContain('AAPL')
    expect(r.points.at(-1)?.positionsNav).toBeCloseTo(1000, 4)
  })

  it('uses cumulative wires for net invested when external flows exist', () => {
    const trades = [buy('AAPL', '2024-01-02', 10, 100)]
    const wires: PortfolioExternalCashFlow[] = [
      {
        id: 'w1',
        portfolioId: 'p1',
        flowDate: '2024-01-02',
        amount: 5000,
        direction: 'deposit',
        currency: 'USD',
      },
    ]
    const histories = {
      AAPL: [
        { date: '2024-01-02', close: 100 },
        { date: '2024-01-03', close: 100 },
      ],
    }
    const r = buildFullReturnProgression({
      trades,
      portfolio,
      scenarios,
      historiesBySymbol: histories,
      asOfDate: '2024-01-03',
      perfCtx,
      externalFlows: wires,
    })
    expect(r.twrMethod).toBe('external')
    expect(r.points.at(-1)?.netInvested).toBeCloseTo(5000, 4)
  })

  it('keeps full NAV flat across a same-price sell (positions drop, cash rises)', () => {
    const trades = [
      buy('AAPL', '2024-01-02', 10, 100),
      {
        ...buy('AAPL', '2024-01-04', 10, 100),
        id: 'sell-aapl',
        side: 'sell' as const,
      },
    ]
    const wires: PortfolioExternalCashFlow[] = [
      {
        id: 'w1',
        portfolioId: 'p1',
        flowDate: '2024-01-02',
        amount: 1000,
        direction: 'deposit',
        currency: 'USD',
      },
    ]
    const histories = {
      AAPL: [
        { date: '2024-01-02', close: 100 },
        { date: '2024-01-03', close: 100 },
        { date: '2024-01-04', close: 100 },
      ],
    }
    const r = buildFullReturnProgression({
      trades,
      portfolio,
      scenarios,
      historiesBySymbol: histories,
      asOfDate: '2024-01-04',
      perfCtx,
      externalFlows: wires,
    })
    const beforeSell = r.points.find((p) => p.date === '2024-01-03')
    const sellDay = r.points.find((p) => p.date === '2024-01-04')
    expect(beforeSell?.positionsNav).toBeCloseTo(1000, 4)
    expect(sellDay?.positionsNav).toBeCloseTo(0, 4)
    expect(beforeSell?.fullNavEod).toBeCloseTo(1000, 4)
    expect(sellDay?.fullNavEod).toBeCloseTo(1000, 4)
  })

  it('builds chart points from wires when no trades are logged', () => {
    const wires: PortfolioExternalCashFlow[] = [
      {
        id: 'w1',
        portfolioId: 'p1',
        flowDate: '2024-01-15',
        amount: 10_000,
        direction: 'deposit',
        currency: 'USD',
      },
      {
        id: 'w2',
        portfolioId: 'p1',
        flowDate: '2024-02-01',
        amount: 2000,
        direction: 'withdrawal',
        currency: 'USD',
      },
    ]
    const r = buildFullReturnProgression({
      trades: [],
      portfolio,
      scenarios,
      historiesBySymbol: {},
      asOfDate: '2024-02-05',
      perfCtx,
      externalFlows: wires,
    })
    expect(r.twrMethod).toBe('external')
    expect(r.points.length).toBeGreaterThan(0)
    const depositDay = r.points.find((p) => p.date === '2024-01-15')
    const afterWithdrawal = r.points.find((p) => p.date === '2024-02-05')
    expect(depositDay?.valueChartNav).toBeCloseTo(10_000, 4)
    expect(depositDay?.netInvested).toBeCloseTo(10_000, 4)
    expect(depositDay?.twrPct).toBeCloseTo(0, 6)
    expect(afterWithdrawal?.valueChartNav).toBeCloseTo(8000, 4)
    expect(afterWithdrawal?.netInvested).toBeCloseTo(8000, 4)
    expect(afterWithdrawal?.twrPct).toBeCloseTo(0, 6)
    const scalar = computeBookTimeWeightedReturn({
      trades: [],
      portfolio,
      scenarios,
      historiesBySymbol: {},
      asOfDate: '2024-02-05',
      perfCtx,
      externalFlows: wires,
    })
    expect(scalar.twr).toBeCloseTo(0, 6)
    expect(scalar.status).toBe('ok')
  })

  it('seeds net invested from wires before the first trade date', () => {
    const trades = [buy('AAPL', '2024-03-01', 10, 100)]
    const wires: PortfolioExternalCashFlow[] = [
      {
        id: 'w1',
        portfolioId: 'p1',
        flowDate: '2024-01-15',
        amount: 15_000,
        direction: 'deposit',
        currency: 'USD',
      },
    ]
    const histories = {
      AAPL: [
        { date: '2024-03-01', close: 100 },
        { date: '2024-03-02', close: 100 },
      ],
    }
    const r = buildFullReturnProgression({
      trades,
      portfolio,
      scenarios,
      historiesBySymbol: histories,
      asOfDate: '2024-03-02',
      perfCtx,
      externalFlows: wires,
    })
    expect(r.points[0]?.date).toBe('2024-01-15')
    const wireOnlyDay = r.points.find((p) => p.date === '2024-01-15')
    expect(wireOnlyDay?.valueChartNav).toBeCloseTo(15_000, 4)
    expect(wireOnlyDay?.positionsNav).toBeCloseTo(0, 4)
    expect(wireOnlyDay?.twrPct).toBeCloseTo(0, 6)
    const preTradeDay = r.points.find((p) => p.date === '2024-02-01')
    expect(preTradeDay?.valueChartNav).toBeCloseTo(15_000, 4)
    const firstPoint = r.points.find((p) => p.date === '2024-03-01')
    expect(firstPoint?.netInvested).toBeCloseTo(15_000, 4)
  })

  it('single-ticker scope omits book wires when externalFlows is empty', () => {
    const trades = [buy('AAPL', '2024-01-02', 10, 100)]
    const bookWires: PortfolioExternalCashFlow[] = [
      {
        id: 'w1',
        portfolioId: 'p1',
        flowDate: '2024-01-02',
        amount: 50_000,
        direction: 'deposit',
        currency: 'USD',
      },
    ]
    const histories = {
      AAPL: [
        { date: '2024-01-02', close: 100 },
        { date: '2024-01-03', close: 100 },
      ],
    }
    const rWhole = buildFullReturnProgression({
      trades,
      portfolio,
      scenarios,
      historiesBySymbol: histories,
      asOfDate: '2024-01-03',
      perfCtx,
      externalFlows: bookWires,
    })
    const rScoped = buildFullReturnProgression({
      trades,
      portfolio,
      scenarios,
      historiesBySymbol: histories,
      asOfDate: '2024-01-03',
      perfCtx,
      externalFlows: [],
    })
    expect(rWhole.twrMethod).toBe('external')
    expect(rScoped.twrMethod).toBe('approximate')
    expect(rWhole.points.at(-1)?.netInvested).toBeCloseTo(50_000, 4)
    expect(rScoped.points.at(-1)?.netInvested).toBeCloseTo(1000, 4)
    expect(rWhole.points.at(-1)?.valueChartNav!).toBeGreaterThan(
      rScoped.points.at(-1)!.valueChartNav!,
    )
    expect(rScoped.points.at(-1)?.valueChartNav).toBeCloseTo(1000, 4)
  })
})