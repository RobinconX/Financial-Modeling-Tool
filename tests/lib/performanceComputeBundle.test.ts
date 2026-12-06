import { describe, expect, it } from 'vitest'
import type { PortfolioExternalCashFlow, PortfolioTrade } from '../../src/types'
import type { PerfDisplayContext } from '../../src/lib/portfolioTradeFx'
import { newPortfolio } from '../../src/lib/portfolio'
import {
  computePerformanceP0,
  computePerformanceP1,
} from '../../src/lib/performanceComputeBundle'
import {
  buildFullReturnProgression,
  computeEquitySymbolsTimeWeightedReturnBatch,
  twrResultFromProgression,
} from '../../src/lib/portfolioReturnProgression'
import {
  computeCapitalContributionStats,
  computePeakPortfolioValue,
} from '../../src/lib/portfolioReturnMetrics'
import { runWithReturnProgressionNavMemo } from '../../src/lib/returnProgressionNavMemo'
import {
  clearPerformanceComputeCache,
  getCachedPerformanceP0,
  setCachedPerformanceP0,
} from '../../src/lib/performanceComputeCache'
import { buildPerformanceComputeCacheKey } from '../../src/lib/performanceComputeFingerprint'

const perfCtx: PerfDisplayContext = {
  displayCurrency: 'USD',
  usdToChf: 0.88,
  quoteCurrencyBySymbol: {},
}

function buy(sym: string, id: string, date: string): PortfolioTrade {
  return {
    id,
    portfolioId: 'p1',
    symbol: sym,
    side: 'buy',
    tradeDate: date,
    shares: 1,
    price: 100,
    currency: 'USD',
  }
}

describe('performanceComputeBundle', () => {
  const trades = [buy('AAPL', '1', '2024-01-02'), buy('MSFT', '2', '2024-01-03')]
  const flows: PortfolioExternalCashFlow[] = []
  const portfolio = { ...newPortfolio('T'), id: 'p1', currentCash: 0 }
  const scenarios: [] = []
  const histories = {
    AAPL: [
      { date: '2024-01-02', close: 100 },
      { date: '2024-01-04', close: 110 },
    ],
    MSFT: [
      { date: '2024-01-02', close: 200 },
      { date: '2024-01-04', close: 210 },
    ],
  }
  const asOfDate = '2024-01-04'

  it('P0 matches inline progression + peak + capital', () => {
    const returnProgressionInput = {
      trades,
      portfolio,
      scenarios,
      historiesBySymbol: histories,
      asOfDate,
      perfCtx,
      externalFlows: flows,
    }
    const p0 = computePerformanceP0({
      returnProgressionInput,
      capitalTrades: trades,
      bookExternalFlows: flows,
      portfolio,
      scenarios,
      historiesBySymbol: histories,
      asOfDate,
      perfCtx,
      currentYear: 2026,
    })
    const expected = runWithReturnProgressionNavMemo(() => {
      const returnProgression = buildFullReturnProgression(returnProgressionInput)
      return {
        returnProgression,
        snapshotTwr: twrResultFromProgression(returnProgression),
        peakPortfolio: computePeakPortfolioValue(
          trades,
          portfolio,
          scenarios,
          histories,
          asOfDate,
          perfCtx,
          2026,
        ),
        capitalStats: computeCapitalContributionStats(trades, asOfDate, perfCtx, flows),
      }
    })
    expect(p0.snapshotTwr).toEqual(expected.snapshotTwr)
    expect(p0.returnProgression.points.map((p) => p.twrPct)).toEqual(
      expected.returnProgression.points.map((p) => p.twrPct),
    )
    expect(p0.returnProgression.points.map((p) => p.netInvested)).toEqual(
      expected.returnProgression.points.map((p) => p.netInvested),
    )
    expect(p0.peakPortfolio).toEqual(expected.peakPortfolio)
    expect(p0.capitalStats).toEqual(expected.capitalStats)
  })

  it('P1 matches batched symbol TWR', () => {
    const progressionBase = {
      portfolio,
      scenarios,
      historiesBySymbol: histories,
      asOfDate,
      perfCtx,
    }
    const tradesBySymbol = {
      AAPL: [trades[0]!],
      MSFT: [trades[1]!],
    }
    const snap = { twr: 0.05, status: 'ok' as const }
    const p1 = computePerformanceP1({
      progressionBase,
      bookExternalFlows: flows,
      summarySymbols: ['AAPL', 'MSFT'],
      tradesBySymbol,
      equitySymbolCount: 2,
      scopeSymbol: null,
      snapshotTwr: snap,
      histPendingSymbols: [],
    })
    const batch = computeEquitySymbolsTimeWeightedReturnBatch(
      ['AAPL', 'MSFT'],
      (sym) => tradesBySymbol[sym as keyof typeof tradesBySymbol] ?? [],
      progressionBase,
      { performanceScopeSymbol: null },
    )
    expect(p1.AAPL).toEqual(batch.get('AAPL'))
    expect(p1.MSFT).toEqual(batch.get('MSFT'))
  })

  it('session cache returns same P0 object shape for identical key', () => {
    clearPerformanceComputeCache()
    const input = {
      portfolioId: 'p1',
      progressionTrades: trades,
      scopedExternalFlows: flows,
      asOfDate,
      scopeSymbol: null,
      perfCtx,
      historiesBySymbol: histories,
      historyPendingKey: '',
    }
    const key = buildPerformanceComputeCacheKey(input)
    const p0 = computePerformanceP0({
      returnProgressionInput: {
        trades,
        portfolio,
        scenarios,
        historiesBySymbol: histories,
        asOfDate,
        perfCtx,
        externalFlows: flows,
      },
      capitalTrades: trades,
      bookExternalFlows: flows,
      portfolio,
      scenarios,
      historiesBySymbol: histories,
      asOfDate,
      perfCtx,
      currentYear: 2026,
    })
    setCachedPerformanceP0(key, p0)
    expect(getCachedPerformanceP0(key)?.snapshotTwr).toEqual(p0.snapshotTwr)
  })
})