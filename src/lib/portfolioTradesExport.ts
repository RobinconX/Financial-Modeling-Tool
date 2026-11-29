import type {
  PortfolioExternalCashFlow,
  PortfolioExternalCashState,
  PortfolioTrade,
  PortfolioTradesState,
} from '../types'
import { externalFlowsForPortfolio } from './portfolioExternalCash'
import { tradesForPortfolio } from './portfolioTrades'

export type PortfolioTradesExportFile = {
  version: 1
  exportedAt: string
  portfolioId: string
  trades: PortfolioTrade[]
  /** Performance wire log (deposits/withdrawals for TWR) — optional on older exports. */
  wires?: PortfolioExternalCashFlow[]
}

/** Round-trippable JSON for **Import** on the same book (fields match import rows). */
export function buildPortfolioTradesExport(
  state: PortfolioTradesState,
  portfolioId: string,
  externalCash?: PortfolioExternalCashState,
): PortfolioTradesExportFile {
  const trades = tradesForPortfolio(state, portfolioId).map((t) => ({
    ...t,
    currency: t.currency ?? 'USD',
    fees: t.fees ?? 0,
  }))
  const wires =
    externalCash != null
      ? externalFlowsForPortfolio(externalCash, portfolioId).map((f) => ({ ...f }))
      : undefined
  return {
    version: 1,
    exportedAt: new Date().toISOString(),
    portfolioId,
    trades,
    ...(wires && wires.length > 0 ? { wires } : {}),
  }
}

export function extractWiresFromExportJson(text: string): unknown[] {
  try {
    const parsed = JSON.parse(text) as unknown
    if (typeof parsed !== 'object' || parsed === null) return []
    const o = parsed as Record<string, unknown>
    if (Array.isArray(o.wires)) return o.wires
    return []
  } catch {
    return []
  }
}

export function mergeImportedWires(
  state: PortfolioExternalCashState,
  rawWires: unknown[],
  portfolioId: string,
): { state: PortfolioExternalCashState; imported: number } {
  const existing = new Set(
    externalFlowsForPortfolio(state, portfolioId).map((f) => f.id),
  )
  const added: PortfolioExternalCashFlow[] = []
  for (const row of rawWires) {
    if (typeof row !== 'object' || row === null) continue
    const o = row as Record<string, unknown>
    const id = String(o.id ?? crypto.randomUUID()).trim()
    if (existing.has(id)) continue
    const flowDate = String(o.flowDate ?? '').slice(0, 10)
    const amount = Math.abs(Number(o.amount))
    const direction = o.direction === 'withdrawal' ? 'withdrawal' : 'deposit'
    const currency = o.currency === 'CHF' ? 'CHF' : 'USD'
    if (!flowDate || !Number.isFinite(amount) || amount <= 0) continue
    added.push({
      id,
      portfolioId,
      flowDate,
      amount,
      direction,
      currency,
      note: typeof o.note === 'string' ? o.note : undefined,
    })
    existing.add(id)
  }
  if (added.length === 0) return { state, imported: 0 }
  return {
    state: { version: 1, flows: [...state.flows, ...added] },
    imported: added.length,
  }
}

export function serializePortfolioTradesExport(payload: PortfolioTradesExportFile): string {
  return `${JSON.stringify(payload, null, 2)}\n`
}

export function downloadPortfolioTradesExport(
  state: PortfolioTradesState,
  portfolioId: string,
  fileStem: string,
  externalCash?: PortfolioExternalCashState,
): void {
  const payload = buildPortfolioTradesExport(state, portfolioId, externalCash)
  const blob = new Blob([serializePortfolioTradesExport(payload)], {
    type: 'application/json',
  })
  const url = URL.createObjectURL(blob)
  const a = document.createElement('a')
  a.href = url
  a.download = `${fileStem}-trades.json`
  a.click()
  URL.revokeObjectURL(url)
}

export function clearTradesForPortfolio(
  state: PortfolioTradesState,
  portfolioId: string,
): PortfolioTradesState {
  return {
    version: 1,
    trades: state.trades.filter((t) => t.portfolioId !== portfolioId),
  }
}