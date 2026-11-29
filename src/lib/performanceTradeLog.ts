import type { PortfolioExternalCashFlow, PortfolioTrade } from '../types'
import {
  externalCashSignedInDisplay,
  type ExternalWireTotals,
  summarizeExternalWireTotals,
} from './portfolioExternalCash'
import type { PerfDisplayContext } from './portfolioTradeFx'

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

export { summarizeExternalWireTotals, type ExternalWireTotals }