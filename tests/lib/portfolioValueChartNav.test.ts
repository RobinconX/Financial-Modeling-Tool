import { describe, expect, it } from 'vitest'
import { buildFullReturnProgression } from '../../src/lib/portfolioReturnProgression'
import {
  portfolioChartTabValueDisplayOnDate,
} from '../../src/lib/portfolio'
import { chartPortfolioValueMoney } from '../../src/components/portfolio/PortfolioReturnChart'
import { todayIsoDate } from '../../src/lib/portfolioTrades'
import type { PortfolioExternalCashFlow, PortfolioTrade, SavedPortfolio } from '../../src/types'
import type { PerfDisplayContext } from '../../src/lib/portfolioTradeFx'
import { newPortfolio } from '../../src/lib/portfolio'

const perfCtx: PerfDisplayContext = {
  displayCurrency: 'USD',
  usdToChf: null,
  quoteCurrencyBySymbol: {},
}

function buy(sym: string, date: string, shares: number, price: number): PortfolioTrade {
  return {
    id: `${sym}-${date}`,
    portfolioId: 'p1',
    symbol: sym,
    side: 'buy',
    tradeDate: date,
    shares,
    price,
    currency: 'USD',
  }
}

describe('valueChartNav (Performance Value series)', () => {
  const portfolio: SavedPortfolio = {
    ...newPortfolio('Test'),
    id: 'p1',
    currentCash: 0,
  }

  it('stays flat across a same-price sell (proceeds in cash)', () => {
    const trades = [
      buy('AAPL', '2024-01-02', 10, 100),
      { ...buy('AAPL', '2024-01-04', 10, 100), id: 's1', side: 'sell' as const },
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
      scenarios: [],
      historiesBySymbol: histories,
      asOfDate: '2024-01-04',
      perfCtx,
      externalFlows: wires,
    })
    const before = r.points.find((p) => p.date === '2024-01-03')
    const sellDay = r.points.find((p) => p.date === '2024-01-04')
    expect(before?.valueChartNav).toBeCloseTo(1000, 4)
    expect(sellDay?.valueChartNav).toBeCloseTo(1000, 4)
    expect(sellDay?.positionsNav).toBeCloseTo(0, 4)
  })

  it('steps up on a deposit and down on a withdrawal', () => {
    const trades = [buy('AAPL', '2024-03-01', 10, 100)]
    const wires: PortfolioExternalCashFlow[] = [
      {
        id: 'd',
        portfolioId: 'p1',
        flowDate: '2024-01-15',
        amount: 5000,
        direction: 'deposit',
        currency: 'USD',
      },
      {
        id: 'w',
        portfolioId: 'p1',
        flowDate: '2024-03-10',
        amount: 2000,
        direction: 'withdrawal',
        currency: 'USD',
      },
    ]
    const histories = {
      AAPL: [
        { date: '2024-03-01', close: 100 },
        { date: '2024-03-10', close: 100 },
      ],
    }
    const r = buildFullReturnProgression({
      trades,
      portfolio,
      scenarios: [],
      historiesBySymbol: histories,
      asOfDate: '2024-03-10',
      perfCtx,
      externalFlows: wires,
    })
    const onBuy = r.points.find((p) => p.date === '2024-03-09')
    const onWithdraw = r.points.find((p) => p.date === '2024-03-10')
    expect(onBuy?.netInvested).toBeCloseTo(5000, 4)
    expect(onWithdraw?.netInvested).toBeCloseTo(3000, 4)
    expect(onWithdraw!.valueChartNav!).toBeLessThan(onBuy!.valueChartNav!)
  })

  it('uses ledger daily marks, not Chart year-grid totals', () => {
    const book: SavedPortfolio = {
      ...newPortfolio('Y'),
      id: 'p1',
      deposits: [{ id: 'd1', year: 2024, amount: 5000, isOpening: true }],
      holdings: [
        {
          id: 'h1',
          symbol: 'AAPL',
          sharesHeld: 10,
          scenarioId: null,
          basis: 'easy' as const,
          yearOverrides: [],
          manualOnly: true,
          manualCurrentPrice: 100,
        },
      ],
    }
    const trades = [buy('AAPL', '2024-06-01', 10, 100)]
    const histories = {
      AAPL: [
        { date: '2024-06-01', close: 100 },
        { date: '2024-06-15', close: 150 },
      ],
    }
    const r = buildFullReturnProgression({
      trades,
      portfolio: book,
      scenarios: [],
      historiesBySymbol: histories,
      asOfDate: '2024-06-15',
      perfCtx,
      externalFlows: [
        {
          id: 'w',
          portfolioId: 'p1',
          flowDate: '2024-06-01',
          amount: 1000,
          direction: 'deposit',
          currency: 'USD',
        },
      ],
    })
    const pt = r.points.find((p) => p.date === '2024-06-15')!
    const chartTab = portfolioChartTabValueDisplayOnDate(
      book,
      [],
      '2024-06-15',
      todayIsoDate(),
      'USD',
      null,
      2024,
    )
    expect(pt.valueChartNav).toBeGreaterThan(1000)
    expect(chartPortfolioValueMoney(pt)).toBe(pt.valueChartNav)
    expect(pt.valueChartNav).not.toBeCloseTo(chartTab, 0)
  })

  it('does not add Cash tab opening to the first chart point', () => {
    const book: SavedPortfolio = {
      ...newPortfolio('Open'),
      id: 'p1',
      deposits: [{ id: 'd1', year: 2024, amount: 5000, isOpening: true, currency: 'USD' }],
    }
    const trades = [buy('AAPL', '2022-05-09', 10, 100)]
    const wires: PortfolioExternalCashFlow[] = [
      {
        id: 'w',
        portfolioId: 'p1',
        flowDate: '2022-05-09',
        amount: 1000,
        direction: 'deposit',
        currency: 'USD',
      },
    ]
    const histories = {
      AAPL: [{ date: '2022-05-09', close: 100 }],
    }
    const r = buildFullReturnProgression({
      trades,
      portfolio: book,
      scenarios: [],
      historiesBySymbol: histories,
      asOfDate: '2022-05-09',
      perfCtx,
      externalFlows: wires,
    })
    const first = r.points[0]!
    expect(first.date).toBe('2022-05-09')
    expect(first.valueChartNav).toBeCloseTo(1000, 4)
    expect(first.valueChartNav).not.toBeCloseTo(6000, 0)
  })

  it('does not apply a 2023 wire to 2022 Value points', () => {
    const book: SavedPortfolio = {
      ...newPortfolio('Y'),
      id: 'p1',
      deposits: [{ id: 'd1', year: 2026, amount: 50_000, isOpening: true, currency: 'USD' }],
    }
    const trades = [buy('AAPL', '2022-05-09', 10, 100)]
    const wires: PortfolioExternalCashFlow[] = [
      {
        id: 'w22',
        portfolioId: 'p1',
        flowDate: '2022-05-09',
        amount: 1000,
        direction: 'deposit',
        currency: 'USD',
      },
      {
        id: 'w23',
        portfolioId: 'p1',
        flowDate: '2023-01-04',
        amount: 10_000,
        direction: 'deposit',
        currency: 'USD',
      },
    ]
    const histories = {
      AAPL: [
        { date: '2022-05-09', close: 100 },
        { date: '2023-01-04', close: 100 },
      ],
    }
    const r = buildFullReturnProgression({
      trades,
      portfolio: book,
      scenarios: [],
      historiesBySymbol: histories,
      asOfDate: '2023-01-04',
      perfCtx,
      externalFlows: wires,
    })
    const p2022 = r.points.find((p) => p.date === '2022-05-09')!
    const p2023 = r.points.find((p) => p.date === '2023-01-04')!
    expect(p2022.valueChartNav!).toBeLessThan(p2023.valueChartNav!)
    expect(p2022.valueChartNav! - p2022.positionsNav!).toBeCloseTo(0, 4)
  })

  it('uses live snapshot marks on the live calendar day', () => {
    const live = todayIsoDate()
    const book: SavedPortfolio = {
      ...newPortfolio('Live'),
      id: 'p1',
      holdings: [
        {
          id: 'h1',
          symbol: 'AAPL',
          sharesHeld: 10,
          scenarioId: null,
          basis: 'easy' as const,
          yearOverrides: [],
          manualOnly: true,
          manualCurrentPrice: 250,
        },
      ],
    }
    const trades = [buy('AAPL', live, 10, 100)]
    const histories = {
      AAPL: [{ date: live, close: 100 }],
    }
    const r = buildFullReturnProgression({
      trades,
      portfolio: book,
      scenarios: [],
      historiesBySymbol: histories,
      asOfDate: live,
      perfCtx,
      externalFlows: [
        {
          id: 'w',
          portfolioId: 'p1',
          flowDate: live,
          amount: 1000,
          direction: 'deposit',
          currency: 'USD',
        },
      ],
    })
    const pt = r.points.find((p) => p.date === live)!
    expect(pt.positionsNav).toBeCloseTo(1000, 4)
    expect(pt.valueChartNav).toBeCloseTo(2500, 4)
  })
})