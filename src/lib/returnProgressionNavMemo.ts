import type { PriceHistoryPoint } from './priceHistory'
import type { PerfDisplayContext } from './portfolioTradeFx'
import type { PortfolioTrade, SavedPortfolio, SavedScenario } from '../types'

export type NavSliceResult = {
  value: number | null
  missingSymbols: string[]
  staleHistorySymbols: string[]
}

type NavMemoEntry = NavSliceResult

let activeCache: Map<string, NavMemoEntry> | null = null

function perfCtxMemoKey(ctx: PerfDisplayContext): string {
  const quotes = Object.keys(ctx.quoteCurrencyBySymbol)
    .sort()
    .map((k) => `${k}:${ctx.quoteCurrencyBySymbol[k]}`)
    .join(',')
  const tradeFx = ctx.usdToChfByTradeDate
  let tradeFxKey = ''
  if (tradeFx && Object.keys(tradeFx).length > 0) {
    const keys = Object.keys(tradeFx).sort()
    tradeFxKey = `${keys.length}|${keys[0]}:${tradeFx[keys[0]!]}|${keys.at(-1)}:${tradeFx[keys.at(-1)!]}`
  }
  return `${ctx.displayCurrency}|${ctx.usdToChf ?? ''}|${quotes}|${tradeFxKey}`
}

function sliceTradeKey(active: PortfolioTrade[]): string {
  if (active.length === 0) return ''
  if (active.length <= 32) {
    return active.map((t) => t.id).sort().join('\x1e')
  }
  const ids = active.map((t) => t.id).sort()
  return `${active.length}\x1f${ids[0]}\x1f${ids[active.length - 1]}\x1f${ids.join(',')}`
}

export function buildNavMemoKey(
  active: PortfolioTrade[],
  markDate: string,
  tradeThroughDate: string,
  liveDay: string,
  markContext: 'progression' | 'snapshot',
  perfCtx: PerfDisplayContext,
): string {
  return [
    sliceTradeKey(active),
    markDate,
    tradeThroughDate,
    liveDay,
    markContext,
    perfCtxMemoKey(perfCtx),
  ].join('\x1d')
}

/** Run a block with a shared NAV slice memo (clear after `fn` returns). */
export function runWithReturnProgressionNavMemo<T>(fn: () => T): T {
  const prev = activeCache
  activeCache = new Map()
  try {
    return fn()
  } finally {
    activeCache = prev
  }
}

export function navMemoGet(key: string): NavMemoEntry | undefined {
  return activeCache?.get(key)
}

export function navMemoSet(key: string, value: NavMemoEntry): void {
  activeCache?.set(key, value)
}

export type NavForSliceArgs = {
  slice: PortfolioTrade[]
  portfolio: SavedPortfolio
  scenarios: SavedScenario[]
  historiesBySymbol: Record<string, PriceHistoryPoint[]>
  markDate: string
  perfCtx: PerfDisplayContext
  tradeThroughDate?: string
  liveDay?: string
  markContext?: 'progression' | 'snapshot'
  compute: (
    active: PortfolioTrade[],
    markContext: 'progression' | 'snapshot',
  ) => NavSliceResult
}

export function navForSliceWithMemo(args: NavForSliceArgs): NavSliceResult {
  const {
    slice,
    markDate,
    perfCtx,
    tradeThroughDate = markDate,
    liveDay,
    markContext = 'progression',
    compute,
  } = args
  const active = slice.filter((t) => t.tradeDate <= tradeThroughDate)
  if (active.length === 0) {
    return { value: 0, missingSymbols: [], staleHistorySymbols: [] }
  }
  const live = liveDay ?? markDate
  const key = buildNavMemoKey(active, markDate, tradeThroughDate, live, markContext, perfCtx)
  const hit = navMemoGet(key)
  if (hit) return hit
  const result = compute(active, markContext)
  navMemoSet(key, result)
  return result
}