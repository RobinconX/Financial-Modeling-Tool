import type {
  PortfolioExternalCashFlow,
  PortfolioExternalCashState,
} from '../types'
import type { PerfDisplayContext } from './portfolioTradeFx'
import { convertAmountToDisplay, usdToChfForTradeFlow } from './portfolioTradeFx'

export const EXTERNAL_CASH_STATE_VERSION = 1 as const

export function emptyPortfolioExternalCash(): PortfolioExternalCashState {
  return { version: EXTERNAL_CASH_STATE_VERSION, flows: [] }
}

function isRecord(v: unknown): v is Record<string, unknown> {
  return typeof v === 'object' && v !== null
}

export function normalizePortfolioExternalCash(
  raw: unknown,
): PortfolioExternalCashState {
  if (!isRecord(raw) || raw.version !== 1 || !Array.isArray(raw.flows)) {
    return emptyPortfolioExternalCash()
  }
  const flows: PortfolioExternalCashFlow[] = []
  for (const row of raw.flows) {
    if (!isRecord(row)) continue
    const portfolioId = String(row.portfolioId ?? '').trim()
    const flowDate = String(row.flowDate ?? '').slice(0, 10)
    const amount = Number(row.amount)
    const dir = row.direction === 'withdrawal' ? 'withdrawal' : 'deposit'
    const currency = row.currency === 'CHF' ? 'CHF' : 'USD'
    const id = String(row.id ?? '').trim()
    if (!id || !portfolioId || !flowDate || !Number.isFinite(amount) || amount <= 0) {
      continue
    }
    flows.push({
      id,
      portfolioId,
      flowDate,
      amount,
      direction: dir,
      currency,
      note: typeof row.note === 'string' ? row.note : undefined,
    })
  }
  flows.sort(
    (a, b) => a.flowDate.localeCompare(b.flowDate) || a.id.localeCompare(b.id),
  )
  return { version: 1, flows }
}

export function externalFlowsForPortfolio(
  state: PortfolioExternalCashState,
  portfolioId: string,
): PortfolioExternalCashFlow[] {
  return state.flows.filter((f) => f.portfolioId === portfolioId)
}

export function externalCashSignedInDisplay(
  flow: PortfolioExternalCashFlow,
  perfCtx: PerfDisplayContext,
): number {
  const amt = convertAmountToDisplay(
    flow.amount,
    flow.currency,
    perfCtx.displayCurrency,
    usdToChfForTradeFlow(flow.flowDate, perfCtx),
  )
  return flow.direction === 'deposit' ? amt : -amt
}

export type ExternalWireTotals = {
  totalDeposits: number
  totalWithdrawals: number
  net: number
}

/** Book wire sums in display currency (deposits and withdrawals as positive magnitudes). */
export function summarizeExternalWireTotals(
  flows: readonly PortfolioExternalCashFlow[],
  perfCtx: PerfDisplayContext,
): ExternalWireTotals {
  let totalDeposits = 0
  let totalWithdrawals = 0
  for (const f of flows) {
    const signed = externalCashSignedInDisplay(f, perfCtx)
    if (signed >= 0) totalDeposits += signed
    else totalWithdrawals += -signed
  }
  return { totalDeposits, totalWithdrawals, net: totalDeposits - totalWithdrawals }
}

/** Signed wires strictly before a calendar date (display currency). */
export function externalWireNetBeforeDate(
  flows: readonly PortfolioExternalCashFlow[],
  beforeDate: string,
  perfCtx: PerfDisplayContext,
): number {
  let sum = 0
  for (const f of flows) {
    if (f.flowDate < beforeDate) {
      sum += externalCashSignedInDisplay(f, perfCtx)
    }
  }
  return sum
}

export function externalCfByDate(
  flows: readonly PortfolioExternalCashFlow[],
  perfCtx: PerfDisplayContext,
): Map<string, number> {
  const byDate = new Map<string, number>()
  for (const f of flows) {
    const signed = externalCashSignedInDisplay(f, perfCtx)
    byDate.set(f.flowDate, (byDate.get(f.flowDate) ?? 0) + signed)
  }
  return byDate
}

/** Peak cumulative wire net (deposits − withdrawals) through asOf, same basis as chart net invested. */
export function externalWirePeakNetThrough(
  flows: readonly PortfolioExternalCashFlow[],
  asOfDate: string,
  perfCtx: PerfDisplayContext,
): number {
  let running = 0
  let peak = 0
  const eligible = flows.filter((f) => f.flowDate <= asOfDate)
  const byDate = externalCfByDate(eligible, perfCtx)
  const dates = [...byDate.keys()].sort((a, b) => a.localeCompare(b))
  for (const date of dates) {
    running += byDate.get(date) ?? 0
    peak = Math.max(peak, running)
  }
  return peak
}

function wireFlowEventLabel(flow: PortfolioExternalCashFlow): string {
  const dir = flow.direction === 'withdrawal' ? 'Withdrawal' : 'Deposit'
  return flow.note?.trim() ? `${dir} (${flow.note.trim()})` : dir
}

export type ExternalWirePeakTimelineRow = {
  date: string
  events: string
  flow: number
  runningTotal: number
  isPeak: boolean
}

export function buildExternalWirePeakTimeline(
  flows: readonly PortfolioExternalCashFlow[],
  asOfDate: string,
  perfCtx: PerfDisplayContext,
): ExternalWirePeakTimelineRow[] {
  const eligible = flows
    .filter((f) => f.flowDate <= asOfDate)
    .sort((a, b) => a.flowDate.localeCompare(b.flowDate) || a.id.localeCompare(b.id))
  const byDate = new Map<string, PortfolioExternalCashFlow[]>()
  for (const f of eligible) {
    const list = byDate.get(f.flowDate) ?? []
    list.push(f)
    byDate.set(f.flowDate, list)
  }
  const dates = [...byDate.keys()].sort((a, b) => a.localeCompare(b))
  let running = 0
  let peak = 0
  const rows: ExternalWirePeakTimelineRow[] = []
  for (const date of dates) {
    const dayFlows = byDate.get(date)!
    let dayFlow = 0
    const labels: string[] = []
    for (const f of dayFlows) {
      const signed = externalCashSignedInDisplay(f, perfCtx)
      dayFlow += signed
      labels.push(wireFlowEventLabel(f))
    }
    running += dayFlow
    peak = Math.max(peak, running)
    rows.push({
      date,
      events: labels.join('; '),
      flow: dayFlow,
      runningTotal: running,
      isPeak: false,
    })
  }
  const peakRows = rows.filter((r) => Math.abs(r.runningTotal - peak) < 1e-6)
  const markPeak = peakRows[peakRows.length - 1]
  if (markPeak) markPeak.isPeak = true
  return rows
}

export function upsertExternalCashFlow(
  state: PortfolioExternalCashState,
  flow: PortfolioExternalCashFlow,
): PortfolioExternalCashState {
  const rest = state.flows.filter((f) => f.id !== flow.id)
  return { version: 1, flows: [...rest, flow] }
}

export function removeExternalCashFlow(
  state: PortfolioExternalCashState,
  id: string,
): PortfolioExternalCashState {
  return { version: 1, flows: state.flows.filter((f) => f.id !== id) }
}

/** Minimal CSV: flowDate, direction, amount, currency (optional), note (optional). */
export function parseExternalCashCsv(
  text: string,
  portfolioId: string,
): { rows: PortfolioExternalCashFlow[]; errors: string[] } {
  const errors: string[] = []
  const rows: PortfolioExternalCashFlow[] = []
  const lines = text.split(/\r?\n/).filter((l) => l.trim())
  if (lines.length < 2) {
    return { rows, errors: ['Need a header row and at least one data row'] }
  }
  const header = lines[0]!.toLowerCase().split(',').map((h) => h.trim())
  const idx = (name: string) => header.indexOf(name)
  const iDate = idx('flowdate') >= 0 ? idx('flowdate') : idx('date')
  const iDir = idx('direction') >= 0 ? idx('direction') : idx('type')
  const iAmt = idx('amount')
  const iCur = idx('currency')
  const iNote = idx('note')
  if (iDate < 0 || iDir < 0 || iAmt < 0) {
    errors.push('CSV must include flowDate (or date), direction (or type), amount')
    return { rows, errors }
  }
  for (let line = 1; line < lines.length; line++) {
    const cols = lines[line]!.split(',').map((c) => c.trim())
    const flowDate = cols[iDate]?.slice(0, 10) ?? ''
    const directionRaw = (cols[iDir] ?? '').toLowerCase()
    const direction =
      directionRaw.startsWith('w') || directionRaw === 'withdrawal'
        ? 'withdrawal'
        : 'deposit'
    const amount = Math.abs(Number(cols[iAmt]))
    const currency = cols[iCur] === 'CHF' ? 'CHF' : 'USD'
    if (!flowDate || !Number.isFinite(amount) || amount <= 0) {
      errors.push(`Row ${line + 1}: invalid date or amount`)
      continue
    }
    rows.push({
      id: crypto.randomUUID(),
      portfolioId,
      flowDate,
      amount,
      direction,
      currency,
      note: iNote >= 0 ? cols[iNote] || undefined : undefined,
    })
  }
  return { rows, errors }
}