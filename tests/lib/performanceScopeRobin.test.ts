import { describe, expect, it } from 'vitest'
import {
  computePerformanceP0,
  computePerformanceP1,
} from '../../src/lib/performanceComputeBundle'
import {
  buildFullReturnProgression,
  twrResultFromProgression,
} from '../../src/lib/portfolioReturnProgression'
import {
  computeCapitalContributionStats,
  computeMoneyWeightedReturn,
  computePortfolioTerminalNav,
} from '../../src/lib/portfolioReturnMetrics'
import { computePortfolioPerformance } from '../../src/lib/portfolioTrades'
import type { PortfolioTrade, SavedScenario } from '../../src/types'
import type { PerfDisplayContext } from '../../src/lib/portfolioTradeFx'
import { newPortfolio } from '../../src/lib/portfolio'
import { performanceP0DisplayForKey } from '../../src/hooks/performanceP0Display'

const perfCtx: PerfDisplayContext = {
  displayCurrency: 'USD',
  usdToChf: null,
  quoteCurrencyBySymbol: {},
}

const SOFI_TRADES: PortfolioTrade[] = [
  { id: 's1', portfolioId: 'p1', symbol: 'SOFI', side: 'buy', tradeDate: '2026-05-19', shares: 40, price: 15.05, currency: 'USD', fees: 1 },
  { id: 's2', portfolioId: 'p1', symbol: 'SOFI', side: 'buy', tradeDate: '2026-06-05', shares: 40, price: 15.69, currency: 'USD', fees: 1 },
  { id: 's3', portfolioId: 'p1', symbol: 'SOFI', side: 'buy', tradeDate: '2026-07-29', shares: 70, price: 14.95, currency: 'USD', fees: 1 },
  { id: 's4', portfolioId: 'p1', symbol: 'SOFI', side: 'buy', tradeDate: '2026-10-12', shares: 50, price: 15.27, currency: 'USD', fees: 1 },
  { id: 's5', portfolioId: 'p1', symbol: 'SOFI', side: 'buy', tradeDate: '2026-10-14', shares: 50, price: 14.24, currency: 'USD', fees: 1 },
  { id: 's6', portfolioId: 'p1', symbol: 'SOFI', side: 'buy', tradeDate: '2026-10-16', shares: 50, price: 14.42, currency: 'USD', fees: 1 },
  { id: 's7', portfolioId: 'p1', symbol: 'SOFI', side: 'buy', tradeDate: '2026-11-19', shares: 50, price: 13.63, currency: 'USD', fees: 1 },
  { id: 's8', portfolioId: 'p1', symbol: 'SOFI', side: 'buy', tradeDate: '2026-11-20', shares: 50, price: 12.69, currency: 'USD', fees: 1 },
]

function otherBookTrades(): PortfolioTrade[] {
  return [
    {
      id: 'a1',
      portfolioId: 'p1',
      symbol: 'AAPL',
      side: 'buy',
      tradeDate: '2024-01-02',
      shares: 100,
      price: 180,
      currency: 'USD',
    },
    {
      id: 'm1',
      portfolioId: 'p1',
      symbol: 'MSFT',
      side: 'buy',
      tradeDate: '2024-06-01',
      shares: 50,
      price: 420,
      currency: 'USD',
    },
  ]
}

function sofiHistoryDaily(): Record<string, { date: string; close: number }[]> {
  const points: { date: string; close: number }[] = []
  const start = Date.parse('2026-05-01T12:00:00Z')
  const end = Date.parse('2026-12-06T12:00:00Z')
  for (let t = start; t <= end; t += 86_400_000) {
    const d = new Date(t)
    const iso = `${d.getUTCFullYear()}-${String(d.getUTCMonth() + 1).padStart(2, '0')}-${String(d.getUTCDate()).padStart(2, '0')}`
    const u =
      (t - Date.parse('2026-05-19T12:00:00Z')) /
      (end - Date.parse('2026-05-19T12:00:00Z'))
    const close = 15.05 + Math.max(0, Math.min(1, u)) * (12.95 - 15.05)
    points.push({ date: iso, close: Math.round(close * 100) / 100 })
  }
  return {
    SOFI: points,
    AAPL: [{ date: '2024-01-02', close: 190 }, { date: '2026-12-06', close: 200 }],
    MSFT: [{ date: '2024-06-01', close: 430 }, { date: '2026-12-06', close: 440 }],
  }
}

describe('Robin SOFI scope on multi-symbol book', () => {
  const portfolio = { ...newPortfolio('Book'), id: 'p1', currentCash: 15_000 }
  const scenarios: SavedScenario[] = []
  const asOfDate = '2026-12-06'
  const bookTrades = [...otherBookTrades(), ...SOFI_TRADES]
  const histories = sofiHistoryDaily()

  it('scoped P0: TWR/MWR negative, snapshot ~ -10.7%, net capital ~5.8K (not whole book)', () => {
    const returnProgressionInput = {
      trades: SOFI_TRADES,
      portfolio,
      scenarios,
      historiesBySymbol: histories,
      asOfDate,
      perfCtx,
      externalFlows: [] as const,
    }
    const p0 = computePerformanceP0({
      returnProgressionInput,
      capitalTrades: SOFI_TRADES,
      bookExternalFlows: [],
      portfolio,
      scenarios,
      historiesBySymbol: histories,
      asOfDate,
      perfCtx,
      currentYear: 2026,
    })

    const summary = computePortfolioPerformance(
      SOFI_TRADES,
      portfolio,
      scenarios,
      histories,
      asOfDate,
      perfCtx,
      'snapshot',
    )
    const cap = p0.capitalStats
    const snapshotReturnPct = summary.totalPnl! / cap.currentNet
    const positionNav = computePortfolioTerminalNav(summary, 0)
    const mwrScoped = computeMoneyWeightedReturn(SOFI_TRADES, positionNav, asOfDate, perfCtx)
    const mwrWithCash = computeMoneyWeightedReturn(
      SOFI_TRADES,
      computePortfolioTerminalNav(summary, 15_000),
      asOfDate,
      perfCtx,
    )

    expect(summary.symbols[0]?.ledgerShares).toBe(400)
    expect(cap.currentNet).toBeCloseTo(5796.6, 0)
    expect(cap.peakNet).toBeCloseTo(5796.6, 0)
    expect(cap.peakNet).toBeLessThan(20_000)
    expect(summary.totalPnl).toBeLessThan(-500)
    expect(snapshotReturnPct).toBeCloseTo(-0.107, 2)
    expect(p0.snapshotTwr.twr).not.toBeNull()
    expect(p0.snapshotTwr.twr!).toBeLessThan(0)
    expect(p0.returnProgression.points.at(-1)?.twrPct).toBe(p0.snapshotTwr.twr)
    expect(mwrScoped.mwr!).toBeLessThan(0)
    expect(Math.abs(mwrWithCash.mwr!)).toBeGreaterThan(1)

    const wholeBookCap = computeCapitalContributionStats(bookTrades, asOfDate, perfCtx)
    expect(wholeBookCap.peakNet).toBeGreaterThan(cap.peakNet * 5)

    for (const pt of p0.returnProgression.points) {
      if (pt.date === '2026-06-05' && pt.twrPct != null) {
        expect(pt.twrPct).toBeLessThan(0.5)
      }
    }
  })

  it('P1 scoped row uses P0 snapshot TWR, not whole-book batch', () => {
    const progressionBase = {
      portfolio,
      scenarios,
      historiesBySymbol: histories,
      asOfDate,
      perfCtx,
    }
    const p0 = computePerformanceP0({
      returnProgressionInput: {
        trades: SOFI_TRADES,
        portfolio,
        scenarios,
        historiesBySymbol: histories,
        asOfDate,
        perfCtx,
        externalFlows: [],
      },
      capitalTrades: SOFI_TRADES,
      bookExternalFlows: [],
      portfolio,
      scenarios,
      historiesBySymbol: histories,
      asOfDate,
      perfCtx,
      currentYear: 2026,
    })
    const tradesBySymbol = {
      SOFI: SOFI_TRADES,
      AAPL: [otherBookTrades()[0]!],
      MSFT: [otherBookTrades()[1]!],
    }
    const p1 = computePerformanceP1({
      progressionBase,
      bookExternalFlows: [],
      summarySymbols: ['SOFI'],
      tradesBySymbol,
      equitySymbolCount: 1,
      scopeSymbol: 'SOFI',
      snapshotTwr: p0.snapshotTwr,
      histPendingSymbols: [],
    })
    expect(p1.SOFI).toEqual(p0.snapshotTwr)
    expect(p1.SOFI!.twr!).toBeLessThan(0)
  })

  it('performanceP0DisplayForKey blocks stale whole-book P0 when SOFI key is active', () => {
    const stub = { returnProgression: {}, snapshotTwr: {}, peakPortfolio: {} }
    const whole = {
      ...stub,
      capitalStats: { currentNet: 77_000, peakNet: 77_000, grossBuys: 1 },
    }
    const sofi = {
      ...stub,
      capitalStats: { currentNet: 5796, peakNet: 5796, grossBuys: 1 },
    }
    const bookKey = 'book-whole'
    const sofiKey = 'book-sofi'
    expect(
      performanceP0DisplayForKey(sofiKey, null, null, whole, bookKey),
    ).toBeNull()
    expect(
      performanceP0DisplayForKey(sofiKey, sofi, sofiKey, whole, bookKey)?.capitalStats,
    ).toEqual(sofi.capitalStats)
  })
})