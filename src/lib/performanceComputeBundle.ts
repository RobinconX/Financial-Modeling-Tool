import type {
  PortfolioExternalCashFlow,
  PortfolioTrade,
  SavedPortfolio,
  SavedScenario,
} from '../types'
import type { PriceHistoryPoint } from './priceHistory'
import type { PerfDisplayContext } from './portfolioTradeFx'
import {
  buildFullReturnProgression,
  computeEquitySymbolTimeWeightedReturn,
  computeEquitySymbolsTimeWeightedReturnBatch,
  symbolTwrIncludesBookWires,
  twrResultFromProgression,
  type BuildFullReturnProgressionInput,
} from './portfolioReturnProgression'
import {
  computeCapitalContributionStats,
  computePeakPortfolioValue,
  type CapitalContributionStats,
  type PeakPortfolioValueStats,
} from './portfolioReturnMetrics'
import type { ReturnProgressionResult, TwrResult } from './portfolioPerformanceStats'
import { runWithReturnProgressionNavMemo } from './returnProgressionNavMemo'
import { tradeInstrument } from './portfolioTradeLedger'

export type PerformanceP0Request = {
  returnProgressionInput: BuildFullReturnProgressionInput
  capitalTrades: readonly PortfolioTrade[]
  bookExternalFlows: readonly PortfolioExternalCashFlow[]
  portfolio: SavedPortfolio
  scenarios: SavedScenario[]
  historiesBySymbol: Record<string, PriceHistoryPoint[]>
  asOfDate: string
  perfCtx: PerfDisplayContext
  currentYear: number
  /** Single-ticker scope: peak portfolio value excludes Cash-tab cash. */
  positionsOnlyPeak?: boolean
}

export type PerformanceP0Result = {
  returnProgression: ReturnProgressionResult
  snapshotTwr: TwrResult
  peakPortfolio: PeakPortfolioValueStats
  capitalStats: CapitalContributionStats
}

export type PerformanceP1Request = {
  progressionBase: Omit<BuildFullReturnProgressionInput, 'trades' | 'externalFlows'>
  bookExternalFlows: readonly PortfolioExternalCashFlow[]
  summarySymbols: string[]
  tradesBySymbol: Record<string, PortfolioTrade[]>
  equitySymbolCount: number
  scopeSymbol: string | null
  snapshotTwr: TwrResult
  histPendingSymbols: string[]
}

export function computePerformanceP0(req: PerformanceP0Request): PerformanceP0Result {
  return runWithReturnProgressionNavMemo(() => {
    const returnProgression = buildFullReturnProgression(req.returnProgressionInput)
    const snapshotTwr = twrResultFromProgression(returnProgression)
    const peakPortfolio = computePeakPortfolioValue(
      [...req.capitalTrades],
      req.portfolio,
      req.scenarios,
      req.historiesBySymbol,
      req.asOfDate,
      req.perfCtx,
      req.currentYear,
      { includeCashTab: !req.positionsOnlyPeak },
    )
    const capitalStats = computeCapitalContributionStats(
      [...req.capitalTrades],
      req.asOfDate,
      req.perfCtx,
      req.returnProgressionInput.externalFlows,
    )
    return { returnProgression, snapshotTwr, peakPortfolio, capitalStats }
  })
}

export function computePerformanceP1(req: PerformanceP1Request): Record<string, TwrResult> {
  return runWithReturnProgressionNavMemo(() => {
    const out: Record<string, TwrResult> = {}
    const batchEquitySymbols: string[] = []
    const soleEquitySymbol =
      req.equitySymbolCount === 1 ? req.summarySymbols.find((s) => {
        const trades = req.tradesBySymbol[s] ?? []
        return trades.some((t) => tradeInstrument(t) !== 'option' && t.symbol === s)
      }) ?? null : null

    for (const sym of req.summarySymbols) {
      if (req.scopeSymbol && sym === req.scopeSymbol) {
        out[sym] = req.snapshotTwr
        continue
      }
      if (
        soleEquitySymbol &&
        sym === soleEquitySymbol &&
        symbolTwrIncludesBookWires(
          req.equitySymbolCount,
          req.scopeSymbol,
          req.bookExternalFlows.length > 0,
        )
      ) {
        out[sym] = req.snapshotTwr
        continue
      }
      if (req.histPendingSymbols.includes(sym)) {
        out[sym] = { twr: null, status: 'unavailable', reason: 'missing price history' }
        continue
      }
      const symTrades = req.tradesBySymbol[sym] ?? []
      const hasEquity = symTrades.some(
        (t) => tradeInstrument(t) !== 'option' && t.symbol === sym,
      )
      if (!hasEquity) {
        out[sym] = { twr: null, status: 'na' }
        continue
      }
      if (req.equitySymbolCount > 1) {
        batchEquitySymbols.push(sym)
        continue
      }
      out[sym] = computeEquitySymbolTimeWeightedReturn(
        sym,
        symTrades,
        req.progressionBase,
        req.bookExternalFlows,
        {
          equitySymbolCount: req.equitySymbolCount,
          performanceScopeSymbol: req.scopeSymbol,
        },
      )
    }

    if (batchEquitySymbols.length > 0) {
      const batch = computeEquitySymbolsTimeWeightedReturnBatch(
        batchEquitySymbols,
        (sym) => req.tradesBySymbol[sym] ?? [],
        req.progressionBase,
        { performanceScopeSymbol: req.scopeSymbol },
      )
      for (const sym of batchEquitySymbols) {
        out[sym] =
          batch.get(sym) ?? { twr: null, status: 'unavailable', reason: 'missing marks' }
      }
    }

    return out
  })
}

export function twrMapToRecord(map: Map<string, TwrResult>): Record<string, TwrResult> {
  return Object.fromEntries(map)
}

export function twrRecordToMap(record: Record<string, TwrResult>): Map<string, TwrResult> {
  return new Map(Object.entries(record))
}