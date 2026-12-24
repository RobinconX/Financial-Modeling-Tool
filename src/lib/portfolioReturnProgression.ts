import type { PortfolioExternalCashFlow, PortfolioTrade, SavedPortfolio, SavedScenario } from '../types'
import type { PriceHistoryPoint } from './priceHistory'
import { isOccSymbol, parseOccSymbol } from './optionContract'
import type { PerfDisplayContext } from './portfolioTradeFx'
import { externalCfByDate, externalWireNetBeforeDate } from './portfolioExternalCash'
import { stepDerivedCashWithImplied } from './portfolioDerivedCash'
import { tradeDayNetCashFlow } from './portfolioReturnMetrics'
import {
  computePortfolioPerformance,
  todayIsoDate,
  type PortfolioPerformanceSummary,
} from './portfolioTrades'
import type {
  ReturnProgressionPoint,
  ReturnProgressionResult,
  ReturnProgressionTwrMethod,
  TwrImpliedCashTopUp,
  TwrResult,
} from './portfolioPerformanceStats'
import { isCarriedHistoryStale } from './portfolioPerformanceStats'
import {
  portfolioOpenCostBasisAt,
  tradeInstrument,
  tradeUnderlying,
  withAutoExpireTrades,
} from './portfolioTradeLedger'
import { navForSliceWithMemo } from './returnProgressionNavMemo'

const TWR_NAV_DENOM_FLOOR = 1e-4

function addUtcDays(isoDate: string, days: number): string {
  const t = Date.parse(`${isoDate}T12:00:00Z`)
  if (!Number.isFinite(t)) return isoDate
  const d = new Date(t + days * 86_400_000)
  const y = d.getUTCFullYear()
  const m = String(d.getUTCMonth() + 1).padStart(2, '0')
  const day = String(d.getUTCDate()).padStart(2, '0')
  return `${y}-${m}-${day}`
}

function tradesThroughDate(
  trades: PortfolioTrade[],
  asOfDate: string,
): PortfolioTrade[] {
  return withAutoExpireTrades(trades, asOfDate).filter((t) => t.tradeDate <= asOfDate)
}

function staleCarriedHistorySymbols(
  summary: PortfolioPerformanceSummary,
  markDate: string,
  liveDay: string,
): string[] {
  if (markDate >= liveDay) return []
  const stale = new Set<string>()
  for (const s of summary.symbols) {
    if (s.ledgerShares === 0) continue
    if (s.markSource !== 'history' || !s.markAsOfDate) continue
    if (!isCarriedHistoryStale(s.markAsOfDate, markDate)) continue
    if (isOccSymbol(s.symbol)) {
      const u =
        s.underlying ?? parseOccSymbol(s.symbol)?.underlying
      if (u) stale.add(u)
      else stale.add(s.symbol)
    } else {
      stale.add(s.symbol)
    }
  }
  return [...stale].sort((a, b) => a.localeCompare(b))
}

function portfolioPositionsNavForSliceUncached(
  active: PortfolioTrade[],
  portfolio: SavedPortfolio,
  scenarios: SavedScenario[],
  historiesBySymbol: Record<string, PriceHistoryPoint[]>,
  markDate: string,
  perfCtx: PerfDisplayContext,
  liveDay: string,
  markContext: 'progression' | 'snapshot',
): { value: number | null; missingSymbols: string[]; staleHistorySymbols: string[] } {
  const summary = computePortfolioPerformance(
    active,
    portfolio,
    scenarios,
    historiesBySymbol,
    markDate,
    perfCtx,
    markContext,
  )
  const missing = new Set<string>()
  for (const s of summary.symbols) {
    if (s.ledgerShares === 0) continue
    if (s.markPrice == null || !Number.isFinite(s.markPrice)) {
      if (isOccSymbol(s.symbol)) {
        const u =
          s.underlying ??
          parseOccSymbol(s.symbol)?.underlying ??
          tradeUnderlying(active.find((t) => t.symbol === s.symbol)!)
        if (u) missing.add(u)
        else missing.add(s.symbol)
      } else {
        missing.add(s.symbol)
      }
    }
  }
  const staleHistorySymbols = staleCarriedHistorySymbols(summary, markDate, liveDay)
  if (missing.size > 0) {
    return { value: null, missingSymbols: [...missing].sort(), staleHistorySymbols }
  }
  let nav = 0
  for (const s of summary.symbols) {
    if (s.marketValue != null && Number.isFinite(s.marketValue)) {
      nav += s.marketValue
    }
  }
  return { value: nav, missingSymbols: [], staleHistorySymbols }
}

function portfolioPositionsNavForSlice(
  slice: PortfolioTrade[],
  portfolio: SavedPortfolio,
  scenarios: SavedScenario[],
  historiesBySymbol: Record<string, PriceHistoryPoint[]>,
  markDate: string,
  perfCtx: PerfDisplayContext,
  tradeThroughDate: string = markDate,
  liveDay: string = todayIsoDate(),
  markContext: 'progression' | 'snapshot' = 'progression',
): { value: number | null; missingSymbols: string[]; staleHistorySymbols: string[] } {
  if (slice.length === 0) return { value: 0, missingSymbols: [], staleHistorySymbols: [] }

  return navForSliceWithMemo({
    slice,
    portfolio,
    scenarios,
    historiesBySymbol,
    markDate,
    perfCtx,
    tradeThroughDate,
    liveDay,
    markContext,
    compute: (active, ctx) =>
      portfolioPositionsNavForSliceUncached(
        active,
        portfolio,
        scenarios,
        historiesBySymbol,
        markDate,
        perfCtx,
        liveDay,
        ctx,
      ),
  })
}

/**
 * Positions-only NAV: sum of open ledger market values (equities + options).
 * Does not include Cash-tab cash or derived settlement cash.
 */
export function portfolioPositionsValueOnDate(
  trades: PortfolioTrade[],
  portfolio: SavedPortfolio,
  scenarios: SavedScenario[],
  historiesBySymbol: Record<string, PriceHistoryPoint[]>,
  markDate: string,
  perfCtx: PerfDisplayContext,
  tradeThroughDate: string = markDate,
  liveDay: string = todayIsoDate(),
): { value: number | null; missingSymbols: string[]; staleHistorySymbols: string[] } {
  const slice = tradesThroughDate(trades, tradeThroughDate)
  return portfolioPositionsNavForSlice(
    slice,
    portfolio,
    scenarios,
    historiesBySymbol,
    markDate,
    perfCtx,
    tradeThroughDate,
    liveDay,
  )
}

export type BuildFullReturnProgressionInput = {
  trades: PortfolioTrade[]
  portfolio: SavedPortfolio
  scenarios: SavedScenario[]
  historiesBySymbol: Record<string, PriceHistoryPoint[]>
  asOfDate?: string
  perfCtx?: PerfDisplayContext
  currentYear?: number
  /** Wire in/out rows for this book (not Cash-tab deposits). */
  externalFlows?: readonly PortfolioExternalCashFlow[]
}

function emptyResult(twrMethod: ReturnProgressionTwrMethod): ReturnProgressionResult {
  return {
    points: [],
    missingHistorySymbols: [],
    staleHistorySymbols: [],
    twrMethod,
    impliedCashTopUps: [],
  }
}

function firstWireDateOnOrBefore(
  flows: readonly PortfolioExternalCashFlow[],
  asOfDate: string,
): string | null {
  let first: string | null = null
  for (const f of flows) {
    if (f.flowDate > asOfDate) continue
    if (!first || f.flowDate < first) first = f.flowDate
  }
  return first
}

/** Chart progression when Performance wires exist but no trades are logged yet. */
function buildWireOnlyReturnProgression(
  bookFlows: readonly PortfolioExternalCashFlow[],
  asOfDate: string,
  perfCtx: PerfDisplayContext,
  externalByDate: Map<string, number>,
): ReturnProgressionResult {
  const first = firstWireDateOnOrBefore(bookFlows, asOfDate)
  if (!first) return emptyResult('external')

  const points: ReturnProgressionPoint[] = []
  let linked = 1
  let prevFullNav: number | null = null
  let derivedCash = externalWireNetBeforeDate(bookFlows, first, perfCtx)
  let runningWireNet = derivedCash
  const impliedCashTopUps: TwrImpliedCashTopUp[] = []

  let date = first
  while (date <= asOfDate) {
    const extCf = externalByDate.get(date) ?? 0
    runningWireNet += extCf
    const cashStep = stepDerivedCashWithImplied(derivedCash, [], extCf, perfCtx)
    derivedCash = cashStep.cash
    const totalExtCf = extCf + cashStep.impliedCf
    if (cashStep.impliedCf > 0) {
      impliedCashTopUps.push({ date, amount: cashStep.impliedCf })
    }

    const navEod = 0
    const fullNavEod =
      Number.isFinite(derivedCash) && derivedCash > -TWR_NAV_DENOM_FLOOR ? derivedCash : null

    let twrPct: number | null = null
    if (fullNavEod != null) {
      if (prevFullNav != null) {
        const denom = prevFullNav + totalExtCf
        if (canLinkExternalTwr(prevFullNav, fullNavEod, denom)) {
          const r = (fullNavEod - prevFullNav - totalExtCf) / denom
          if (Number.isFinite(r) && r > -0.9999 && Math.abs(r) < 5) {
            linked *= 1 + r
          }
        }
      }
      twrPct = linked - 1
      if (fullNavEod > TWR_NAV_DENOM_FLOOR) prevFullNav = fullNavEod
    }

    points.push({
      date,
      positionsNav: navEod,
      fullNavEod,
      valueChartNav: fullNavEod,
      netInvested: runningWireNet,
      twrPct,
      totalPnl: null,
      returnPct: null,
      mwrCumPct: null,
    })

    date = addUtcDays(date, 1)
  }

  return {
    points,
    missingHistorySymbols: [],
    staleHistorySymbols: [],
    twrMethod: 'external',
    impliedCashTopUps,
  }
}

function canLinkExternalTwr(
  prevFullNav: number,
  fullNavEod: number,
  denom: number,
): boolean {
  if (!Number.isFinite(prevFullNav) || !Number.isFinite(fullNavEod)) return false
  if (prevFullNav <= TWR_NAV_DENOM_FLOOR || fullNavEod <= TWR_NAV_DENOM_FLOOR) {
    return false
  }
  if (!Number.isFinite(denom) || denom <= TWR_NAV_DENOM_FLOOR) return false
  return true
}

/**
 * Daily TWR on full NAV (positions + derived cash) when external flows exist;
 * otherwise IBKR-style trade-day neutralization on positions-only NAV.
 */
export function buildFullReturnProgression(
  input: BuildFullReturnProgressionInput,
): ReturnProgressionResult {
  const {
    trades,
    portfolio,
    scenarios,
    historiesBySymbol,
    asOfDate = todayIsoDate(),
    perfCtx,
    externalFlows = [],
  } = input

  const bookFlows = externalFlows.filter((f) => f.portfolioId === portfolio.id)
  const twrMethod: ReturnProgressionTwrMethod =
    bookFlows.length > 0 ? 'external' : 'approximate'
  const externalByDate = perfCtx ? externalCfByDate(bookFlows, perfCtx) : new Map<string, number>()

  if (!perfCtx) {
    return emptyResult(twrMethod)
  }
  if (trades.length === 0) {
    if (bookFlows.length === 0) return emptyResult(twrMethod)
    return buildWireOnlyReturnProgression(bookFlows, asOfDate, perfCtx, externalByDate)
  }

  const liveDay = todayIsoDate()
  const hasOptions = trades.some((t) => tradeInstrument(t) === 'option')
  const sortedEquityTrades = hasOptions
    ? []
    : [...trades]
        .filter((t) => t.tradeDate <= asOfDate)
        .sort((a, b) => a.tradeDate.localeCompare(b.tradeDate) || a.id.localeCompare(b.id))
  let equityTradeIdx = 0
  const sliceAccum: PortfolioTrade[] = []

  let firstTrade: string | null = null
  for (const t of trades) {
    if (t.tradeDate > asOfDate) continue
    if (!firstTrade || t.tradeDate < firstTrade) firstTrade = t.tradeDate
  }
  if (!firstTrade || firstTrade > asOfDate) {
    return emptyResult(twrMethod)
  }

  let chartStart = firstTrade
  if (twrMethod === 'external') {
    const firstWire = firstWireDateOnOrBefore(bookFlows, asOfDate)
    if (firstWire && firstWire < firstTrade) chartStart = firstWire
  }

  const missingHistory = new Set<string>()
  const staleHistory = new Set<string>()
  const points: ReturnProgressionPoint[] = []
  let linked = 1
  let prevNav: number | null = null
  let prevFullNav: number | null = null
  const wireNetAtChartStart =
    twrMethod === 'external' && perfCtx
      ? externalWireNetBeforeDate(bookFlows, chartStart, perfCtx)
      : 0
  let derivedCash = wireNetAtChartStart
  let runningWireNet = wireNetAtChartStart
  const impliedCashTopUps: TwrImpliedCashTopUp[] = []
  let date = chartStart
  while (date <= asOfDate) {
    let slice: PortfolioTrade[]
    let dayTrades: PortfolioTrade[]
    let sliceBeforeDay: PortfolioTrade[]

    if (hasOptions) {
      const expanded = withAutoExpireTrades(trades, date)
      sliceBeforeDay = expanded.filter((t) => t.tradeDate < date)
      dayTrades = expanded.filter((t) => t.tradeDate === date)
      slice = expanded.filter((t) => t.tradeDate <= date)
    } else {
      sliceBeforeDay = sliceAccum
      dayTrades = []
      while (
        equityTradeIdx < sortedEquityTrades.length &&
        sortedEquityTrades[equityTradeIdx]!.tradeDate === date
      ) {
        const t = sortedEquityTrades[equityTradeIdx]!
        sliceAccum.push(t)
        dayTrades.push(t)
        equityTradeIdx++
      }
      slice = sliceAccum
    }

    if (slice.length === 0) {
      if (twrMethod === 'external' && date < firstTrade) {
        const extCf = externalByDate.get(date) ?? 0
        runningWireNet += extCf
        const cashStep = stepDerivedCashWithImplied(derivedCash, [], extCf, perfCtx)
        derivedCash = cashStep.cash
        const totalExtCf = extCf + cashStep.impliedCf
        if (cashStep.impliedCf > 0) {
          impliedCashTopUps.push({ date, amount: cashStep.impliedCf })
        }

        const navEod = 0
        const fullNavEod =
          Number.isFinite(derivedCash) && derivedCash > -TWR_NAV_DENOM_FLOOR ? derivedCash : null

        let twrPct: number | null = null
        if (fullNavEod != null) {
          if (prevFullNav != null) {
            const denom = prevFullNav + totalExtCf
            if (canLinkExternalTwr(prevFullNav, fullNavEod, denom)) {
              const r = (fullNavEod - prevFullNav - totalExtCf) / denom
              if (Number.isFinite(r) && r > -0.9999 && Math.abs(r) < 5) {
                linked *= 1 + r
              }
            }
          }
          twrPct = linked - 1
          if (fullNavEod > TWR_NAV_DENOM_FLOOR) prevFullNav = fullNavEod
        }

        points.push({
          date,
          positionsNav: navEod,
          fullNavEod,
          valueChartNav: fullNavEod,
          netInvested: runningWireNet,
          twrPct,
          totalPnl: null,
          returnPct: null,
          mwrCumPct: null,
        })
      }
      date = addUtcDays(date, 1)
      continue
    }

    const hasTradeToday = dayTrades.length > 0
    const dayFlow = tradeDayNetCashFlow(dayTrades, perfCtx)
    const extCf = externalByDate.get(date) ?? 0
    runningWireNet += extCf
    const cashStep = stepDerivedCashWithImplied(derivedCash, dayTrades, extCf, perfCtx)
    derivedCash = cashStep.cash
    const totalExtCf = extCf + cashStep.impliedCf
    if (cashStep.impliedCf > 0) {
      impliedCashTopUps.push({ date, amount: cashStep.impliedCf })
    }

    const { value: navEod, missingSymbols, staleHistorySymbols } =
      portfolioPositionsNavForSlice(
        slice,
        portfolio,
        scenarios,
        historiesBySymbol,
        date,
        perfCtx,
        date,
        liveDay,
      )
    for (const m of missingSymbols) missingHistory.add(m)
    for (const s of staleHistorySymbols) staleHistory.add(s)

    const fullNavEod =
      navEod != null && Number.isFinite(derivedCash) ? navEod + derivedCash : null

    let twrPct: number | null = null
    if (twrMethod === 'external') {
      if (fullNavEod != null) {
        if (prevFullNav != null) {
          const denom = prevFullNav + totalExtCf
          if (canLinkExternalTwr(prevFullNav, fullNavEod, denom)) {
            const r = (fullNavEod - prevFullNav - totalExtCf) / denom
            if (Number.isFinite(r) && r > -0.9999 && Math.abs(r) < 5) {
              linked *= 1 + r
            }
          }
        }
        twrPct = linked - 1
        if (fullNavEod > TWR_NAV_DENOM_FLOOR) prevFullNav = fullNavEod
        prevNav = navEod
      } else {
        twrPct = null
      }
    } else if (navEod != null) {
      if (prevNav != null) {
        const safePrev = Math.abs(prevNav) >= TWR_NAV_DENOM_FLOOR ? prevNav : TWR_NAV_DENOM_FLOOR
        if (hasTradeToday) {
          const { value: bmv, missingSymbols: bmvMissing, staleHistorySymbols: bmvStale } =
            portfolioPositionsNavForSlice(
              sliceBeforeDay,
              portfolio,
              scenarios,
              historiesBySymbol,
              date,
              perfCtx,
              addUtcDays(date, -1),
              liveDay,
            )
          for (const m of bmvMissing) missingHistory.add(m)
          for (const s of bmvStale) staleHistory.add(s)
          if (bmv != null && bmv > TWR_NAV_DENOM_FLOOR) {
            const r = (navEod - bmv - dayFlow) / bmv
            if (Number.isFinite(r) && r > -0.9999 && Math.abs(r) < 5) linked *= 1 + r
          }
        } else if (navEod > TWR_NAV_DENOM_FLOOR) {
          const r = (navEod - safePrev) / safePrev
          if (Number.isFinite(r) && r > -0.9999 && Math.abs(r) < 5) linked *= 1 + r
        }
      }
      twrPct = linked - 1
      prevNav = navEod
    } else {
      twrPct = null
    }

    const chartNetInvested =
      twrMethod === 'external'
        ? runningWireNet
        : portfolioOpenCostBasisAt(slice, date, perfCtx)

    let valuePositionsNav = navEod
    if (date === liveDay && navEod != null) {
      const liveNav = portfolioPositionsNavForSlice(
        slice,
        portfolio,
        scenarios,
        historiesBySymbol,
        date,
        perfCtx,
        date,
        liveDay,
        'snapshot',
      )
      for (const m of liveNav.missingSymbols) missingHistory.add(m)
      for (const s of liveNav.staleHistorySymbols) staleHistory.add(s)
      if (liveNav.value != null) valuePositionsNav = liveNav.value
    }

    const valueChartNav =
      valuePositionsNav != null && Number.isFinite(derivedCash)
        ? valuePositionsNav + derivedCash
        : null

    points.push({
      date,
      positionsNav: navEod,
      fullNavEod: twrMethod === 'external' ? fullNavEod : null,
      valueChartNav,
      netInvested: chartNetInvested,
      twrPct,
      totalPnl: null,
      returnPct: null,
      mwrCumPct: null,
    })

    date = addUtcDays(date, 1)
  }

  return {
    points,
    missingHistorySymbols: [...missingHistory].sort(),
    staleHistorySymbols: [...staleHistory].sort(),
    twrMethod,
    impliedCashTopUps,
  }
}

export function twrResultFromProgression(prog: ReturnProgressionResult): TwrResult {
  if (prog.points.length === 0) {
    return { twr: null, status: 'na', reason: 'No trades' }
  }
  const last = prog.points[prog.points.length - 1]!
  if (last.twrPct == null) {
    const reason =
      prog.missingHistorySymbols.length > 0
        ? `missing history for ${prog.missingHistorySymbols.slice(0, 3).join(', ')}`
        : 'missing marks'
    return { twr: null, status: 'unavailable', reason }
  }
  return { twr: last.twrPct, status: 'ok' }
}

export function computeBookTimeWeightedReturn(
  input: BuildFullReturnProgressionInput,
): TwrResult {
  return twrResultFromProgression(buildFullReturnProgression(input))
}

/**
 * Whole-book wires attach only when this symbol is the sole equity on the book
 * (no multi-ticker wire allocation).
 */
export function symbolTwrIncludesBookWires(
  equitySymbolCount: number,
  performanceScopeSymbol: string | null | undefined,
  bookHasWires: boolean,
): boolean {
  return Boolean(bookHasWires && !performanceScopeSymbol && equitySymbolCount === 1)
}

/** Per-equity TWR via the same progression engine as the return chart. */
export function computeEquitySymbolTimeWeightedReturn(
  symbol: string,
  symbolTrades: readonly PortfolioTrade[],
  base: Omit<BuildFullReturnProgressionInput, 'trades' | 'externalFlows'>,
  bookExternalFlows: readonly PortfolioExternalCashFlow[],
  options: {
    equitySymbolCount: number
    performanceScopeSymbol: string | null | undefined
  },
): TwrResult {
  const equityTrades = symbolTrades.filter(
    (t) => tradeInstrument(t) !== 'option' && t.symbol === symbol,
  )
  if (equityTrades.length === 0) return { twr: null, status: 'na' }

  const attachWires = symbolTwrIncludesBookWires(
    options.equitySymbolCount,
    options.performanceScopeSymbol,
    bookExternalFlows.length > 0,
  )

  return computeBookTimeWeightedReturn({
    ...base,
    trades: [...equityTrades],
    externalFlows: attachWires ? bookExternalFlows : [],
  })
}

type SymbolApproxWalk = {
  symbol: string
  sortedTrades: PortfolioTrade[]
  sliceAccum: PortfolioTrade[]
  tradeIdx: number
  firstTrade: string
  linked: number
  prevNav: number | null
  missingHistory: Set<string>
  staleHistory: Set<string>
  lastTwrPct: number | null
}

function twrResultFromSymbolWalk(walk: SymbolApproxWalk): TwrResult {
  if (walk.sortedTrades.length === 0) {
    return { twr: null, status: 'na' }
  }
  if (walk.lastTwrPct == null) {
    const missing = [...walk.missingHistory].sort()
    const reason =
      missing.length > 0
        ? `missing history for ${missing.slice(0, 3).join(', ')}`
        : 'missing marks'
    return { twr: null, status: 'unavailable', reason }
  }
  return { twr: walk.lastTwrPct, status: 'ok' }
}

/**
 * One calendar walk for multi-equity per-symbol TWR (no book wires on rows).
 * Matches `computeEquitySymbolTimeWeightedReturn` when wires are not attached.
 */
export function computeEquitySymbolsTimeWeightedReturnBatch(
  symbols: readonly string[],
  tradesForSymbol: (sym: string) => readonly PortfolioTrade[],
  base: Omit<BuildFullReturnProgressionInput, 'trades' | 'externalFlows'>,
  _options: {
    performanceScopeSymbol: string | null | undefined
  },
): Map<string, TwrResult> {
  const out = new Map<string, TwrResult>()
  const { portfolio, scenarios, historiesBySymbol, asOfDate = todayIsoDate(), perfCtx } = base
  if (!perfCtx) {
    for (const sym of symbols) out.set(sym, { twr: null, status: 'unavailable', reason: 'missing marks' })
    return out
  }

  const liveDay = todayIsoDate()
  const walks: SymbolApproxWalk[] = []
  let loopStart: string | null = null

  for (const symbol of symbols) {
    const equityTrades = tradesForSymbol(symbol).filter(
      (t) => tradeInstrument(t) !== 'option' && t.symbol === symbol,
    )
    if (equityTrades.length === 0) {
      out.set(symbol, { twr: null, status: 'na' })
      continue
    }
    const sortedTrades = [...equityTrades]
      .filter((t) => t.tradeDate <= asOfDate)
      .sort((a, b) => a.tradeDate.localeCompare(b.tradeDate) || a.id.localeCompare(b.id))
    const firstTrade: string | null = sortedTrades[0]?.tradeDate ?? null
    if (!firstTrade || firstTrade > asOfDate) {
      out.set(symbol, { twr: null, status: 'na' })
      continue
    }
    if (!loopStart || firstTrade < loopStart) loopStart = firstTrade
    walks.push({
      symbol,
      sortedTrades,
      sliceAccum: [],
      tradeIdx: 0,
      firstTrade,
      linked: 1,
      prevNav: null,
      missingHistory: new Set(),
      staleHistory: new Set(),
      lastTwrPct: null,
    })
  }

  if (!loopStart || walks.length === 0) return out

  let date = loopStart
  while (date <= asOfDate) {
    for (const walk of walks) {
      if (date < walk.firstTrade) continue

      const sliceBeforeDay = walk.sliceAccum
      const dayTrades: PortfolioTrade[] = []
      while (
        walk.tradeIdx < walk.sortedTrades.length &&
        walk.sortedTrades[walk.tradeIdx]!.tradeDate === date
      ) {
        const t = walk.sortedTrades[walk.tradeIdx]!
        walk.sliceAccum.push(t)
        dayTrades.push(t)
        walk.tradeIdx++
      }
      const slice = walk.sliceAccum
      if (slice.length === 0) continue

      const hasTradeToday = dayTrades.length > 0
      const dayFlow = tradeDayNetCashFlow(dayTrades, perfCtx)

      const { value: navEod, missingSymbols, staleHistorySymbols } =
        portfolioPositionsNavForSlice(
          slice,
          portfolio,
          scenarios,
          historiesBySymbol,
          date,
          perfCtx,
          date,
          liveDay,
        )
      for (const m of missingSymbols) walk.missingHistory.add(m)
      for (const s of staleHistorySymbols) walk.staleHistory.add(s)

      let twrPct: number | null = null
      if (navEod != null) {
        if (walk.prevNav != null) {
          const safePrev =
            Math.abs(walk.prevNav) >= TWR_NAV_DENOM_FLOOR
              ? walk.prevNav
              : TWR_NAV_DENOM_FLOOR
          if (hasTradeToday) {
            const { value: bmv, missingSymbols: bmvMissing, staleHistorySymbols: bmvStale } =
              portfolioPositionsNavForSlice(
                sliceBeforeDay,
                portfolio,
                scenarios,
                historiesBySymbol,
                date,
                perfCtx,
                addUtcDays(date, -1),
                liveDay,
              )
            for (const m of bmvMissing) walk.missingHistory.add(m)
            for (const s of bmvStale) walk.staleHistory.add(s)
            if (bmv != null && bmv > TWR_NAV_DENOM_FLOOR) {
              const r = (navEod - bmv - dayFlow) / bmv
              if (Number.isFinite(r) && r > -0.9999 && Math.abs(r) < 5) {
                walk.linked *= 1 + r
              }
            }
          } else if (navEod > TWR_NAV_DENOM_FLOOR) {
            const r = (navEod - safePrev) / safePrev
            if (Number.isFinite(r) && r > -0.9999 && Math.abs(r) < 5) walk.linked *= 1 + r
          }
        }
        twrPct = walk.linked - 1
        walk.prevNav = navEod
      }
      walk.lastTwrPct = twrPct
    }
    date = addUtcDays(date, 1)
  }

  for (const walk of walks) {
    out.set(walk.symbol, twrResultFromSymbolWalk(walk))
  }
  return out
}