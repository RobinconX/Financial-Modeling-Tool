import type { PortfolioExternalCashFlow, PortfolioTrade } from '../types'
import type { PerfDisplayContext } from './portfolioTradeFx'
import type { PriceHistoryPoint } from './priceHistory'

export type PerformanceComputeFingerprintInput = {
  portfolioId: string
  progressionTrades: readonly PortfolioTrade[]
  scopedExternalFlows: readonly PortfolioExternalCashFlow[]
  asOfDate: string
  scopeSymbol: string | null
  perfCtx: PerfDisplayContext
  historiesBySymbol: Record<string, readonly PriceHistoryPoint[]>
  historyPendingKey: string
}

function perfCtxKey(ctx: PerfDisplayContext): string {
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

function tradeFingerprint(trades: readonly PortfolioTrade[]): string {
  if (trades.length === 0) return '0'
  if (trades.length <= 64) {
    return trades
      .map((t) => `${t.id}\t${t.tradeDate}\t${t.side}\t${t.shares}\t${t.price}\t${t.currency ?? ''}`)
      .sort()
      .join('\n')
  }
  const head = trades.slice(0, 8)
  const tail = trades.slice(-8)
  return `${trades.length}\n${[...head, ...tail].map((t) => t.id).join(',')}`
}

function flowFingerprint(flows: readonly PortfolioExternalCashFlow[]): string {
  return flows
    .map((f) => `${f.id}\t${f.flowDate}\t${f.direction}\t${f.amount}\t${f.currency}`)
    .sort()
    .join('\n')
}

function historyFingerprint(histories: Record<string, readonly PriceHistoryPoint[]>): string {
  return Object.keys(histories)
    .sort()
    .map((sym) => {
      const pts = histories[sym] ?? []
      const last = pts.at(-1)
      return `${sym}:${pts.length}:${last?.date ?? ''}:${last?.close ?? ''}`
    })
    .join('|')
}

/** Stable cache key for Performance progression + TWR compute. */
export function buildPerformanceComputeCacheKey(
  input: PerformanceComputeFingerprintInput,
): string {
  return [
    input.portfolioId,
    input.asOfDate,
    input.scopeSymbol ?? '',
    perfCtxKey(input.perfCtx),
    tradeFingerprint(input.progressionTrades),
    flowFingerprint(input.scopedExternalFlows),
    historyFingerprint(input.historiesBySymbol),
    input.historyPendingKey,
  ].join('\x1e')
}

export type PerformanceP1FingerprintInput = PerformanceComputeFingerprintInput & {
  summarySymbols: string[]
  equitySymbolCount: number
  bookExternalFlows: readonly PortfolioExternalCashFlow[]
  tradesBySymbolKeys: string[]
}

export function buildPerformanceP1CacheKey(input: PerformanceP1FingerprintInput): string {
  return [
    buildPerformanceComputeCacheKey(input),
    input.equitySymbolCount,
    input.summarySymbols.sort().join(','),
    flowFingerprint(input.bookExternalFlows),
    input.tradesBySymbolKeys.sort().join(','),
  ].join('\x1f')
}