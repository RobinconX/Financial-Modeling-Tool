import type { PortfolioExternalCashFlow, PortfolioTrade } from '../types'
import { tradeInstrument } from './portfolioTradeLedger'
import {
  externalCashSignedInDisplay,
  type ExternalWireTotals,
  summarizeExternalWireTotals,
} from './portfolioExternalCash'
import type { PerfDisplayContext } from './portfolioTradeFx'
import type { TradeLogKindFilter } from './performancePanelUi'

export type PerformanceLogTradeRow = {
  kind: 'trade'
  sortDate: string
  trade: PortfolioTrade
}

export type PerformanceLogWireRow = {
  kind: 'wire'
  sortDate: string
  flow: PortfolioExternalCashFlow
  /** Signed amount in display currency. */
  signedDisplay: number
  /** Absolute display amount for presentation. */
  displayAmount: number
}

export type PerformanceLogRow = PerformanceLogTradeRow | PerformanceLogWireRow

export type PerformanceLogDrawerKind = 'equity' | 'option' | 'wire'

export function buildPerformanceLogRows(
  trades: readonly PortfolioTrade[],
  wires: readonly PortfolioExternalCashFlow[],
  perfCtx: PerfDisplayContext,
): PerformanceLogRow[] {
  const rows: PerformanceLogRow[] = []
  for (const trade of trades) {
    rows.push({ kind: 'trade', sortDate: trade.tradeDate, trade })
  }
  for (const flow of wires) {
    const signedDisplay = externalCashSignedInDisplay(flow, perfCtx)
    rows.push({
      kind: 'wire',
      sortDate: flow.flowDate,
      flow,
      signedDisplay,
      displayAmount: Math.abs(signedDisplay),
    })
  }
  rows.sort((a, b) => b.sortDate.localeCompare(a.sortDate) || a.kind.localeCompare(b.kind))
  return rows
}

export function tradesForPerformanceLog(
  filter: TradeLogKindFilter,
  scopedTrades: readonly PortfolioTrade[],
  portfolioTrades: readonly PortfolioTrade[],
): readonly PortfolioTrade[] {
  if (filter === 'options') {
    return portfolioTrades.filter((t) => tradeInstrument(t) === 'option')
  }
  if (filter === 'equities') {
    return scopedTrades.filter((t) => tradeInstrument(t) !== 'option')
  }
  if (filter === 'wires') return []
  return scopedTrades
}

/** Book wires apply to whole-portfolio Performance only — not single-ticker scope. */
export function externalFlowsForPerformanceScope(
  bookFlows: readonly PortfolioExternalCashFlow[],
  scopeSymbol: string | null,
): readonly PortfolioExternalCashFlow[] {
  return scopeSymbol ? [] : bookFlows
}

export function wiresForPerformanceLog(
  filter: TradeLogKindFilter,
  bookFlows: readonly PortfolioExternalCashFlow[],
  scopeSymbol: string | null,
): readonly PortfolioExternalCashFlow[] {
  if (scopeSymbol) return []
  if (filter === 'wires' || filter === 'all') {
    return bookFlows
  }
  return []
}

export function buildFilteredPerformanceLogRows(
  filter: TradeLogKindFilter,
  scopedTrades: readonly PortfolioTrade[],
  portfolioTrades: readonly PortfolioTrade[],
  bookFlows: readonly PortfolioExternalCashFlow[],
  scopeSymbol: string | null,
  perfCtx: PerfDisplayContext,
): PerformanceLogRow[] {
  const trades = tradesForPerformanceLog(filter, scopedTrades, portfolioTrades)
  const wires = wiresForPerformanceLog(filter, bookFlows, scopeSymbol)
  return buildPerformanceLogRows(trades, wires, perfCtx)
}

export { summarizeExternalWireTotals, type ExternalWireTotals }