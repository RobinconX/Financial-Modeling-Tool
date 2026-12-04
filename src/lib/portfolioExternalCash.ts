import type {
  PortfolioExternalCashFlow,
  PortfolioExternalCashState,
} from '../types'
import type { PerfDisplayContext } from './portfolioTradeFx'
import { convertAmountToDisplay, usdToChfForTradeFlow } from './portfolioTradeFx'
import { parseCsvLine } from './portfolioTradesImport'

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

export function clearWiresForPortfolio(
  state: PortfolioExternalCashState,
  portfolioId: string,
): PortfolioExternalCashState {
  return {
    version: EXTERNAL_CASH_STATE_VERSION,
    flows: state.flows.filter((f) => f.portfolioId !== portfolioId),
  }
}

function normalizeHeaderKey(raw: string): string {
  return raw.toLowerCase().trim().replace(/[^a-z0-9]/g, '')
}

function columnIndex(headerNorms: string[], ...keys: string[]): number {
  for (const k of keys) {
    const i = headerNorms.indexOf(k)
    if (i >= 0) return i
  }
  return -1
}

/** Accept yyyy-MM-dd, yyyyMMdd, or IBKR Date/Time with optional ;time suffix. */
export function parseWireFlowDate(raw: string): string {
  const head = raw.trim().split(';')[0]!.trim()
  if (/^\d{8}$/.test(head)) {
    return `${head.slice(0, 4)}-${head.slice(4, 6)}-${head.slice(6, 8)}`
  }
  if (/^\d{4}-\d{2}-\d{2}/.test(head)) return head.slice(0, 10)
  return head.slice(0, 10)
}

const IBKR_EXCLUDED_TYPE =
  /dividend|withhold|interest|fee|commission|tax|payment in lieu|bond interest|adj|corporate action|credit int|debit int/i

const IBKR_WIRE_TYPE =
  /deposit|withdraw|disbursement|fund transfer|electronic fund|wire|internal transfer/i

function isIbkrCashTransferExport(headerNorms: string[]): boolean {
  if (headerNorms.includes('flowdate')) return false
  const hasAmount = columnIndex(headerNorms, 'amount') >= 0
  const hasDate =
    columnIndex(headerNorms, 'flowdate', 'date', 'settledate', 'settledatetarget', 'datetime') >= 0
  const hasType = columnIndex(headerNorms, 'direction', 'type') >= 0
  return hasAmount && hasDate && hasType && columnIndex(headerNorms, 'settledate', 'datetime') >= 0
}

function parseWireDirection(
  directionRaw: string,
  signedAmount: number,
): PortfolioExternalCashFlow['direction'] {
  const t = directionRaw.toLowerCase().trim()
  const hasDeposit = /deposit/.test(t)
  const hasWithdraw = /withdraw|disbursement/.test(t)
  if (hasDeposit && hasWithdraw) {
    return signedAmount < 0 ? 'withdrawal' : 'deposit'
  }
  if (hasWithdraw || (t.startsWith('w') && t !== 'wire')) {
    return 'withdrawal'
  }
  if (hasDeposit || t.startsWith('d')) {
    return 'deposit'
  }
  return signedAmount < 0 ? 'withdrawal' : 'deposit'
}

function parseWireCurrency(raw: string | undefined): 'USD' | 'CHF' {
  const c = (raw ?? 'USD').trim().toUpperCase()
  return c === 'CHF' ? 'CHF' : 'USD'
}

/** Generic CSV: flowDate, direction, amount, currency (optional), note (optional).
 *  IBKR Activity Flex (Cash Transactions): Settle Date, Amount, Type, Currency / CurrencyPrimary, Description (optional). */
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
  const headerRaw = parseCsvLine(lines[0]!).map((h) => h.trim())
  const headerNorms = headerRaw.map(normalizeHeaderKey)
  const iDate = columnIndex(
    headerNorms,
    'flowdate',
    'date',
    'settledate',
    'settledatetarget',
    'datetime',
  )
  const iDir = columnIndex(headerNorms, 'direction', 'type')
  const iAmt = columnIndex(headerNorms, 'amount')
  const iCur = columnIndex(headerNorms, 'currency', 'currencyprimary')
  const iNote = columnIndex(headerNorms, 'note', 'description')
  const ibkrMode = isIbkrCashTransferExport(headerNorms)

  if (iDate < 0 || iDir < 0 || iAmt < 0) {
    errors.push(
      'CSV must include date (flowDate, date, Settle Date, or Date/Time), direction (or Type), and Amount',
    )
    return { rows, errors }
  }

  let skippedNonWire = 0
  for (let line = 1; line < lines.length; line++) {
    const cols = parseCsvLine(lines[line]!).map((c) => c.trim())
    const typeRaw = cols[iDir] ?? ''
    if (ibkrMode) {
      if (IBKR_EXCLUDED_TYPE.test(typeRaw)) {
        skippedNonWire++
        continue
      }
      if (typeRaw && !IBKR_WIRE_TYPE.test(typeRaw)) {
        skippedNonWire++
        continue
      }
    }
    const signedAmount = Number(cols[iAmt])
    const flowDate = parseWireFlowDate(cols[iDate] ?? '')
    const direction = parseWireDirection(typeRaw, signedAmount)
    const amount = Math.abs(signedAmount)
    const currency = parseWireCurrency(cols[iCur])
    if (!flowDate || !/^\d{4}-\d{2}-\d{2}$/.test(flowDate) || !Number.isFinite(amount) || amount <= 0) {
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

  if (rows.length === 0 && skippedNonWire > 0) {
    errors.push(
      'No deposit or withdrawal rows found — IBKR exports must include transfer Type rows (deposits / withdrawals)',
    )
  }

  return { rows, errors }
}