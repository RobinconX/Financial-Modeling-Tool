import { useEffect, useMemo, useRef, useState, useTransition } from 'react'
import type { PortfolioExternalCashFlow, PortfolioTrade, SavedPortfolio, SavedScenario } from '../types'
import type { PerfDisplayContext } from '../lib/portfolioTradeFx'
import {
  buildPerformanceComputeCacheKey,
  buildPerformanceP1CacheKey,
} from '../lib/performanceComputeFingerprint'
import type { BuildFullReturnProgressionInput } from '../lib/portfolioReturnProgression'
import {
  twrRecordToMap,
  type PerformanceP0Request,
  type PerformanceP1Request,
} from '../lib/performanceComputeBundle'
import {
  getCachedPerformanceP0,
  getCachedPerformanceP1,
  setCachedPerformanceP0,
  setCachedPerformanceP1,
} from '../lib/performanceComputeCache'
import { runPerformanceP0Async, runPerformanceP1Async } from '../lib/performanceComputeClient'
import { performanceP0DisplayForKey } from './performanceP0Display'
import type { ReturnProgressionResult, TwrResult } from '../lib/portfolioPerformanceStats'
import type {
  CapitalContributionStats,
  PeakPortfolioValueStats,
} from '../lib/portfolioReturnMetrics'

const EMPTY_PROGRESSION: ReturnProgressionResult = {
  points: [],
  missingHistorySymbols: [],
  staleHistorySymbols: [],
  twrMethod: 'approximate',
  impliedCashTopUps: [],
}

const EMPTY_TWR: TwrResult = { twr: null, status: 'na' }

const EMPTY_PEAK: PeakPortfolioValueStats = { peakValue: 0, peakDate: null, valueAsOf: 0 }

const EMPTY_CAPITAL: CapitalContributionStats = {
  currentNet: 0,
  peakNet: 0,
  grossBuys: 0,
}

export type PerformanceProgressionComputeArgs = {
  portfolio: SavedPortfolio
  scenarios: SavedScenario[]
  progressionTrades: readonly PortfolioTrade[]
  capitalTrades: readonly PortfolioTrade[]
  returnProgressionInput: BuildFullReturnProgressionInput
  scopedExternalFlows: readonly PortfolioExternalCashFlow[]
  bookExternalFlows: readonly PortfolioExternalCashFlow[]
  historyPoints: Record<string, { date: string; close: number }[]>
  asOfDate: string
  perfCtx: PerfDisplayContext
  currentYear: number
  scopeSymbol: string | null
  summarySymbols: string[]
  tradesBySymbol: Map<string, PortfolioTrade[]>
  equitySymbolCount: number
  historyPendingKey: string
  histPendingSymbols: string[]
}

export function usePerformanceProgressionCompute(args: PerformanceProgressionComputeArgs) {
  const [, startTransition] = useTransition()
  const [p0Result, setP0Result] = useState<{
    returnProgression: ReturnProgressionResult
    snapshotTwr: TwrResult
    peakPortfolio: PeakPortfolioValueStats
    capitalStats: CapitalContributionStats
  } | null>(null)
  const staleP0Ref = useRef(p0Result)
  const staleP0CacheKeyRef = useRef<string | null>(null)
  const p0ResultCacheKeyRef = useRef<string | null>(null)
  const [isChartUpdating, setIsChartUpdating] = useState(false)
  const [twrBySymbol, setTwrBySymbol] = useState<Map<string, TwrResult>>(() => new Map())
  const [isTwrColumnUpdating, setIsTwrColumnUpdating] = useState(false)

  const fingerprintInput = useMemo(
    () => ({
      portfolioId: args.portfolio.id,
      progressionTrades: args.progressionTrades,
      scopedExternalFlows: args.scopedExternalFlows,
      asOfDate: args.asOfDate,
      scopeSymbol: args.scopeSymbol,
      perfCtx: args.perfCtx,
      historiesBySymbol: args.historyPoints,
      historyPendingKey: args.historyPendingKey,
    }),
    [
      args.portfolio.id,
      args.progressionTrades,
      args.scopedExternalFlows,
      args.asOfDate,
      args.scopeSymbol,
      args.perfCtx,
      args.historyPoints,
      args.historyPendingKey,
    ],
  )

  const p0CacheKey = useMemo(
    () => buildPerformanceComputeCacheKey(fingerprintInput),
    [fingerprintInput],
  )

  const tradesBySymbolRecord = useMemo(() => {
    const out: Record<string, PortfolioTrade[]> = {}
    for (const [k, v] of args.tradesBySymbol) out[k] = v
    return out
  }, [args.tradesBySymbol])

  const p1CacheKey = useMemo(
    () =>
      buildPerformanceP1CacheKey({
        ...fingerprintInput,
        summarySymbols: args.summarySymbols,
        equitySymbolCount: args.equitySymbolCount,
        bookExternalFlows: args.bookExternalFlows,
        tradesBySymbolKeys: Object.keys(tradesBySymbolRecord),
      }),
    [
      fingerprintInput,
      args.summarySymbols,
      args.equitySymbolCount,
      args.bookExternalFlows,
      tradesBySymbolRecord,
    ],
  )

  const p0Request = useMemo((): PerformanceP0Request => {
    return {
      returnProgressionInput: args.returnProgressionInput,
      capitalTrades: args.capitalTrades,
      bookExternalFlows: args.bookExternalFlows,
      portfolio: args.portfolio,
      scenarios: args.scenarios,
      historiesBySymbol: args.historyPoints,
      asOfDate: args.asOfDate,
      perfCtx: args.perfCtx,
      currentYear: args.currentYear,
      positionsOnlyPeak: args.scopeSymbol != null,
    }
  }, [
    args.returnProgressionInput,
    args.capitalTrades,
    args.bookExternalFlows,
    args.portfolio,
    args.scenarios,
    args.historyPoints,
    args.asOfDate,
    args.perfCtx,
    args.currentYear,
    args.scopeSymbol,
  ])

  useEffect(() => {
    let cancelled = false
    const cached = getCachedPerformanceP0(p0CacheKey)
    if (cached) {
      startTransition(() => {
        setP0Result({
          returnProgression: cached.returnProgression,
          snapshotTwr: cached.snapshotTwr,
          peakPortfolio: cached.peakPortfolio,
          capitalStats: cached.capitalStats,
        })
        setIsChartUpdating(false)
      })
      staleP0Ref.current = {
        returnProgression: cached.returnProgression,
        snapshotTwr: cached.snapshotTwr,
        peakPortfolio: cached.peakPortfolio,
        capitalStats: cached.capitalStats,
      }
      staleP0CacheKeyRef.current = p0CacheKey
      p0ResultCacheKeyRef.current = p0CacheKey
      return () => {
        cancelled = true
      }
    }

    staleP0Ref.current = p0Result ?? staleP0Ref.current
    if (p0Result != null && p0ResultCacheKeyRef.current != null) {
      staleP0CacheKeyRef.current = p0ResultCacheKeyRef.current
    }
    setIsChartUpdating(true)

    void runPerformanceP0Async(p0Request).then((result) => {
      if (cancelled) return
      setCachedPerformanceP0(p0CacheKey, result)
      const slice = {
        returnProgression: result.returnProgression,
        snapshotTwr: result.snapshotTwr,
        peakPortfolio: result.peakPortfolio,
        capitalStats: result.capitalStats,
      }
      startTransition(() => {
        setP0Result(slice)
        p0ResultCacheKeyRef.current = p0CacheKey
        setIsChartUpdating(false)
      })
      staleP0Ref.current = slice
      staleP0CacheKeyRef.current = p0CacheKey
    })

    return () => {
      cancelled = true
    }
  }, [p0CacheKey, p0Request, startTransition])

  const snapshotTwrForP1 = p0Result?.snapshotTwr ?? staleP0Ref.current?.snapshotTwr ?? EMPTY_TWR

  const p1Request = useMemo((): PerformanceP1Request | null => {
    if (!p0Result && !staleP0Ref.current) return null
    return {
      progressionBase: {
        portfolio: args.portfolio,
        scenarios: args.scenarios,
        historiesBySymbol: args.historyPoints,
        asOfDate: args.asOfDate,
        perfCtx: args.perfCtx,
        currentYear: args.currentYear,
      },
      bookExternalFlows: args.bookExternalFlows,
      summarySymbols: args.summarySymbols,
      tradesBySymbol: tradesBySymbolRecord,
      equitySymbolCount: args.equitySymbolCount,
      scopeSymbol: args.scopeSymbol,
      snapshotTwr: snapshotTwrForP1,
      histPendingSymbols: args.histPendingSymbols,
    }
  }, [
    args.portfolio,
    args.scenarios,
    args.historyPoints,
    args.asOfDate,
    args.perfCtx,
    args.currentYear,
    args.bookExternalFlows,
    args.summarySymbols,
    args.equitySymbolCount,
    args.scopeSymbol,
    args.histPendingSymbols,
    tradesBySymbolRecord,
    snapshotTwrForP1,
    p0Result,
  ])

  useEffect(() => {
    if (!p1Request) return
    let cancelled = false

    const cached = getCachedPerformanceP1(p1CacheKey)
    if (cached) {
      startTransition(() => {
        setTwrBySymbol(twrRecordToMap(cached))
        setIsTwrColumnUpdating(false)
      })
      return () => {
        cancelled = true
      }
    }

    setIsTwrColumnUpdating(true)

    const run = () => {
      void runPerformanceP1Async(p1Request).then((result) => {
        if (cancelled) return
        setCachedPerformanceP1(p1CacheKey, result)
        startTransition(() => {
          setTwrBySymbol(twrRecordToMap(result))
          setIsTwrColumnUpdating(false)
        })
      })
    }

    if (typeof requestIdleCallback !== 'undefined') {
      const id = requestIdleCallback(run, { timeout: 1500 })
      return () => {
        cancelled = true
        cancelIdleCallback(id)
      }
    }
    const timer = window.setTimeout(run, 0)
    return () => {
      cancelled = true
      window.clearTimeout(timer)
    }
  }, [p1CacheKey, p1Request, startTransition])

  const display = performanceP0DisplayForKey(
    p0CacheKey,
    p0Result,
    p0ResultCacheKeyRef.current,
    staleP0Ref.current,
    staleP0CacheKeyRef.current,
  )

  return {
    returnProgression: display?.returnProgression ?? EMPTY_PROGRESSION,
    snapshotTwr: display?.snapshotTwr ?? EMPTY_TWR,
    peakPortfolio: display?.peakPortfolio ?? EMPTY_PEAK,
    capitalStats: display?.capitalStats ?? EMPTY_CAPITAL,
    twrBySymbol,
    isChartUpdating,
    isTwrColumnUpdating,
  }
}