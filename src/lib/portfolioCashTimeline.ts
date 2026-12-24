import type {
  DisplayCurrency,
  PortfolioAction,
  PortfolioDeposit,
  PortfolioHolding,
  SavedPortfolio,
  SavedScenario,
} from '../types'
import { formatPrice } from './format'
import { toDisplay } from './fx'
import {
  equityPricePerUnitSuffix,
  instrumentTypeForHolding,
} from './instrumentType'
import type { CashLedgerOrderingMode } from './portfolioCashLedgerOrdering'
import {
  actionTradePrice,
  cashAtYear,
  getActions,
  getDeposits,
  holdingDisplayName,
  lastExplicitDepositYear,
  openingCashUsd,
  openingDeposit,
  remainingDepositAmount,
  resolveDepositAmount,
  resolvePerpetualYearlyAmount,
  normalizePlanMonth,
  isoDateForPlanMonth,
  withResolvedDepositAmounts,
  type DepositResolveContext,
} from './portfolio'

export type CashTimelineColumn = 'now' | 'year'

export type { CashLedgerOrderingMode } from './portfolioCashLedgerOrdering'

export type CashTimelineLine = {
  /** ISO calendar date (synthetic). */
  date: string
  dateLabel: string
  label: string
  /** Buy/sell only: per-unit price in display currency, e.g. "@ $10.00/sh (auto)". */
  priceLabel?: string
  /** USD book; 0 when needsFx. */
  signedUsd: number
  needsFx?: boolean
  balanceAfterUsd: number
  isDeficit?: boolean
  shortfallUsd?: number
}

export type CashLiquidityTimeline = {
  title: string
  assumptionNote: string
  startBalanceUsd: number
  endBalanceUsd: number
  lines: CashTimelineLine[]
  firstDeficit: { dateLabel: string; shortfallUsd: number } | null
  emptyMessage: string
}

type DraftFlow =
  | {
      kind: 'deposit'
      sortKey: string
      id: string
      label: string
      deposit: PortfolioDeposit | null
      perpetual: boolean
      usd: number | null
      needsFx: boolean
    }
  | {
      kind: 'sell' | 'buy'
      sortKey: string
      id: string
      label: string
      action: PortfolioAction
      usd: number
    }

function parseIsoDate(s: string): Date {
  const [y, m, d] = s.split('-').map(Number)
  return new Date(Date.UTC(y!, m! - 1, d!))
}

function formatIso(d: Date): string {
  return d.toISOString().slice(0, 10)
}

function addUtcDays(iso: string, days: number): string {
  const d = parseIsoDate(iso)
  d.setUTCDate(d.getUTCDate() + days)
  return formatIso(d)
}

function daysInclusive(fromIso: string, toIso: string): number {
  const a = parseIsoDate(fromIso).getTime()
  const b = parseIsoDate(toIso).getTime()
  return Math.max(1, Math.floor((b - a) / 86_400_000) + 1)
}

function assumedDateLabel(iso: string): string {
  return `${iso} (assumed)`
}

function yearOnlyDateLabel(windowEnd: string): string {
  return `${windowEnd} (year only)`
}

function liquidityAssumptionNote(ordering: CashLedgerOrderingMode): string {
  const month =
    'Optional Month on deposits and planned trades uses the 15th of that month.'
  const totals = 'Yearly cash totals are unchanged; only ledger ordering affects the running path.'
  if (ordering === 'pessimistic') {
    return `${month} Rows without a month use pessimistic ordering (buys before sells and deposits) with illustrative dates marked (assumed). ${totals}`
  }
  if (ordering === 'stated') {
    return `${month} Rows without a month appear at the end of the period as (year only), after all dated rows. ${totals}`
  }
  return `${month} Rows without a month use optimistic ordering (deposits and sells before buys) with illustrative dates marked (assumed). ${totals}`
}

function tierOrder(flow: DraftFlow, ordering: CashLedgerOrderingMode): number {
  if (ordering === 'pessimistic') {
    if (flow.kind === 'buy') return 0
    if (flow.kind === 'sell') return 1
    return 2
  }
  if (flow.kind === 'deposit') return 0
  if (flow.kind === 'sell') return 1
  return 2
}

function buildActionPriceLabel(
  action: PortfolioAction,
  holding: PortfolioHolding,
  scenarios: SavedScenario[],
  currentYear: number,
  displayCurrency: DisplayCurrency,
  usdToChf: number | null,
): string | undefined {
  const byScenario = new Map(scenarios.map((s) => [s.id, s]))
  const scenario =
    holding.scenarioId && !holding.manualOnly
      ? (byScenario.get(holding.scenarioId) ?? null)
      : null
  const px = actionTradePrice(action, holding, scenario, currentYear)
  if (px == null || !(px > 0)) return undefined
  const auto = !(action.price != null && action.price > 0)
  const linked = scenario
  const symbolScenarios = scenarios.filter((sc) => sc.symbol === holding.symbol.toUpperCase())
  const instrumentType = instrumentTypeForHolding(linked, symbolScenarios)
  const suffix = holding.option
    ? 'contract'
    : equityPricePerUnitSuffix(instrumentType, holding.symbol)
  const pxDisp = toDisplay(px, displayCurrency, usdToChf)
  const formatted = formatPrice(pxDisp, displayCurrency)
  return `@ ${formatted}/${suffix}${auto ? ' (auto)' : ''}`
}

function depositNeedsFx(d: PortfolioDeposit, ctx?: DepositResolveContext | null): boolean {
  const source = d.source === 'surplus' ? 'surplus' : 'fixed'
  if (source === 'surplus') {
    if (!ctx?.usdToChf || ctx.usdToChf <= 0) return true
    if (!ctx.incomeCostLines?.length || !d.surplusScenarioId) return true
    return false
  }
  if (d.currency === 'CHF' && (!ctx?.usdToChf || ctx.usdToChf <= 0)) return true
  return false
}

function perpetualNeedsFx(
  portfolio: SavedPortfolio,
  ctx?: DepositResolveContext | null,
): boolean {
  const p = portfolio.perpetualYearlyDeposit
  if (!p) return false
  const source = p.source === 'surplus' ? 'surplus' : 'fixed'
  if (source === 'surplus') {
    if (!ctx?.usdToChf || ctx.usdToChf <= 0) return true
    if (!ctx.incomeCostLines?.length || !p.surplusScenarioId) return true
    return false
  }
  if (p.currency === 'CHF' && (!ctx?.usdToChf || ctx.usdToChf <= 0)) return true
  return false
}

/** USD book flow amount for a deposit row (use resolved `bookPortfolio` amounts). */
function depositAmountUsdForYearBook(
  d: PortfolioDeposit,
  currentYear: number,
): number {
  if (d.isOpening) return 0
  if (d.year === currentYear) {
    return remainingDepositAmount(d, null)
  }
  return resolveDepositAmount(d, null)
}

function perpetualAmountUsdForYear(
  portfolio: SavedPortfolio,
  year: number,
  ctx?: DepositResolveContext | null,
): { usd: number; needsFx: boolean } {
  const last = lastExplicitDepositYear(portfolio, year)
  if (year <= last) return { usd: 0, needsFx: false }
  const p = portfolio.perpetualYearlyDeposit
  if (!p) return { usd: 0, needsFx: false }
  if (perpetualNeedsFx(portfolio, ctx)) {
    return { usd: 0, needsFx: true }
  }
  return { usd: resolvePerpetualYearlyAmount(p, ctx), needsFx: false }
}

function explicitFlowDate(flow: DraftFlow, year: number): string | null {
  if (flow.kind === 'deposit') {
    if (flow.perpetual || !flow.deposit) return null
    const m = normalizePlanMonth(flow.deposit.month)
    return m != null ? isoDateForPlanMonth(year, m) : null
  }
  const m = normalizePlanMonth(flow.action.month)
  return m != null ? isoDateForPlanMonth(year, m) : null
}

type ResolvedFlowDate = {
  flow: DraftFlow
  date: string
  dateKind: 'explicit' | 'assumed' | 'yearOnly'
}

function assignAssumedDates(
  flows: DraftFlow[],
  windowStart: string,
  windowEnd: string,
  ordering: 'optimistic' | 'pessimistic',
): { flow: DraftFlow; date: string }[] {
  const deposits = flows.filter((f) => f.kind === 'deposit')
  const sells = flows.filter((f) => f.kind === 'sell')
  const buys = flows.filter((f) => f.kind === 'buy')
  const totalDays = daysInclusive(windowStart, windowEnd)

  function datesForTier(tier: DraftFlow[], tierIndex: number, tierCount: number): string[] {
    if (tier.length === 0) return []
    const segStart = Math.floor((totalDays * tierIndex) / tierCount)
    const segEnd = Math.floor((totalDays * (tierIndex + 1)) / tierCount) - 1
    const segLen = Math.max(1, segEnd - segStart + 1)
    if (tier.length === 1) {
      return [addUtcDays(windowStart, segStart)]
    }
    return tier.map((_, i) => {
      const day =
        segStart + Math.floor((i * (segLen - 1)) / Math.max(1, tier.length - 1))
      return addUtcDays(windowStart, Math.min(day, totalDays - 1))
    })
  }

  let depDates: string[]
  let sellDates: string[]
  let buyDates: string[]
  if (ordering === 'pessimistic') {
    buyDates = datesForTier(buys, 0, 3)
    sellDates = datesForTier(sells, 1, 3)
    depDates = datesForTier(deposits, 2, 3)
  } else {
    depDates = datesForTier(deposits, 0, 3)
    sellDates = datesForTier(sells, 1, 3)
    buyDates = datesForTier(buys, 2, 3)
  }

  const out: { flow: DraftFlow; date: string }[] = []
  deposits.forEach((f, i) => out.push({ flow: f, date: depDates[i]! }))
  sells.forEach((f, i) => out.push({ flow: f, date: sellDates[i]! }))
  buys.forEach((f, i) => out.push({ flow: f, date: buyDates[i]! }))
  out.sort((a, b) => a.date.localeCompare(b.date) || a.flow.sortKey.localeCompare(b.flow.sortKey))
  return out
}

function resolveFlowDates(
  flows: DraftFlow[],
  windowStart: string,
  windowEnd: string,
  year: number,
  ordering: CashLedgerOrderingMode,
): ResolvedFlowDate[] {
  const explicitRows: ResolvedFlowDate[] = []
  const noMonth: DraftFlow[] = []
  for (const flow of flows) {
    const explicit = explicitFlowDate(flow, year)
    if (explicit) {
      explicitRows.push({ flow, date: explicit, dateKind: 'explicit' })
    } else {
      noMonth.push(flow)
    }
  }

  if (ordering === 'stated') {
    explicitRows.sort(
      (a, b) =>
        a.date.localeCompare(b.date) || a.flow.sortKey.localeCompare(b.flow.sortKey),
    )
    const yearOnlyRows: ResolvedFlowDate[] = noMonth
      .map((flow) => ({ flow, date: windowEnd, dateKind: 'yearOnly' as const }))
      .sort((a, b) => a.flow.sortKey.localeCompare(b.flow.sortKey))
    return [...explicitRows, ...yearOnlyRows]
  }

  const assumedTier: 'optimistic' | 'pessimistic' =
    ordering === 'pessimistic' ? 'pessimistic' : 'optimistic'
  const undated: ResolvedFlowDate[] = assignAssumedDates(
    noMonth,
    windowStart,
    windowEnd,
    assumedTier,
  ).map(({ flow, date }) => ({ flow, date, dateKind: 'assumed' as const }))

  const dated = [...explicitRows, ...undated]
  dated.sort((a, b) => {
    const byDate = a.date.localeCompare(b.date)
    if (byDate !== 0) return byDate
    const byTier = tierOrder(a.flow, ordering) - tierOrder(b.flow, ordering)
    if (byTier !== 0) return byTier
    return a.flow.sortKey.localeCompare(b.flow.sortKey)
  })
  return dated
}

function dateLabelForResolved(
  resolved: ResolvedFlowDate,
  windowEnd: string,
): string {
  if (resolved.dateKind === 'assumed') return assumedDateLabel(resolved.date)
  if (resolved.dateKind === 'yearOnly') return yearOnlyDateLabel(windowEnd)
  return resolved.date
}

function describeDepositLabel(d: PortfolioDeposit | null, perpetual: boolean, year: number): string {
  if (perpetual) return `Perpetual deposit (${year})`
  if (d?.source === 'surplus') return `Budget surplus deposit (${year})`
  if (d?.isOpening) return 'Opening cash'
  return `Planned deposit (${year})`
}

function actionSignedUsd(
  a: PortfolioAction,
  portfolio: SavedPortfolio,
  scenarios: SavedScenario[],
  currentYear: number,
): number | null {
  const holdingsById = new Map(portfolio.holdings.map((h) => [h.id, h]))
  const byScenario = new Map(scenarios.map((s) => [s.id, s]))
  const holding = holdingsById.get(a.holdingId)
  if (!holding) return null
  const scenario =
    holding.scenarioId && !holding.manualOnly
      ? (byScenario.get(holding.scenarioId) ?? null)
      : null
  const px = actionTradePrice(a, holding, scenario, currentYear)
  if (px == null || !(px > 0)) return null
  const gross = a.shares * px
  return a.type === 'buy' ? -gross : gross
}

function timelineStartBalanceUsd(
  portfolio: SavedPortfolio,
  scenarios: SavedScenario[],
  year: number,
  currentYear: number,
  usdToChfForOpening: number | null,
): number {
  let start = cashAtYear(portfolio, year - 1, scenarios, currentYear)
  const opening = openingDeposit(portfolio)
  if (opening && opening.year === year) {
    start += openingCashUsd(portfolio, usdToChfForOpening)
  }
  return start
}

function buildDraftFlows(
  rawPortfolio: SavedPortfolio,
  bookPortfolio: SavedPortfolio,
  scenarios: SavedScenario[],
  year: number,
  currentYear: number,
  _column: CashTimelineColumn,
  ctx?: DepositResolveContext | null,
): DraftFlow[] {
  const flows: DraftFlow[] = []
  const bookDepositsById = new Map(getDeposits(bookPortfolio).map((d) => [d.id, d]))

  for (const rawD of getDeposits(rawPortfolio)) {
    if (rawD.isOpening) continue
    if (rawD.year !== year) continue
    const bookD = bookDepositsById.get(rawD.id)
    const needsFx = depositNeedsFx(rawD, ctx)
    const usd = bookD != null && !needsFx ? depositAmountUsdForYearBook(bookD, currentYear) : 0
    if (!needsFx && !(usd > 0)) continue
    flows.push({
      kind: 'deposit',
      sortKey: `deposit:${rawD.id}`,
      id: rawD.id,
      label: describeDepositLabel(rawD, false, year),
      deposit: rawD,
      perpetual: false,
      usd: needsFx ? null : usd,
      needsFx,
    })
  }

  const perpNeedsFx = perpetualNeedsFx(rawPortfolio, ctx)
  const perpBook = perpetualAmountUsdForYear(bookPortfolio, year, null)
  if (perpNeedsFx || perpBook.usd > 0) {
    flows.push({
      kind: 'deposit',
      sortKey: 'deposit:perpetual',
      id: 'perpetual',
      label: describeDepositLabel(null, true, year),
      deposit: null,
      perpetual: true,
      usd: perpNeedsFx ? null : perpBook.usd,
      needsFx: perpNeedsFx,
    })
  }

  const holdingsById = new Map(bookPortfolio.holdings.map((h) => [h.id, h]))
  const sells: DraftFlow[] = []
  const buys: DraftFlow[] = []
  for (const a of getActions(bookPortfolio)) {
    if (a.year !== year || !(a.shares > 0)) continue
    const holding = holdingsById.get(a.holdingId)
    const name = holding ? holdingDisplayName(holding) : 'Position'
    const signed = actionSignedUsd(a, bookPortfolio, scenarios, currentYear)
    if (signed == null) continue
    const unit = holding?.option ? 'contract' : 'sh'
    const verb = a.type === 'sell' ? 'Sell' : 'Buy'
    const draft: DraftFlow = {
      kind: a.type === 'sell' ? 'sell' : 'buy',
      sortKey: `${name.toLowerCase()}:${a.id}`,
      id: a.id,
      label: `${verb} ${name} (${a.shares} ${unit})`,
      action: a,
      usd: signed,
    }
    if (a.type === 'sell') sells.push(draft)
    else buys.push(draft)
  }

  const depositFlows = flows.filter((f) => f.kind === 'deposit')
  depositFlows.sort((a, b) => a.sortKey.localeCompare(b.sortKey))
  sells.sort((a, b) => a.sortKey.localeCompare(b.sortKey))
  buys.sort((a, b) => a.sortKey.localeCompare(b.sortKey))

  return [...depositFlows, ...sells, ...buys]
}

export function buildCashLiquidityTimeline(
  portfolio: SavedPortfolio,
  scenarios: SavedScenario[],
  opts: {
    column: CashTimelineColumn
    /** Set when column is `year` (future year column). */
    year?: number
    currentYear?: number
    todayIso?: string
    ctx?: DepositResolveContext | null
    ordering?: CashLedgerOrderingMode
    displayCurrency?: DisplayCurrency
    usdToChf?: number | null
  },
): CashLiquidityTimeline {
  const currentYear = opts.currentYear ?? new Date().getFullYear()
  const todayIso = opts.todayIso ?? formatIso(new Date())
  const ctx = opts.ctx ?? null
  const column = opts.column
  const year = column === 'now' ? currentYear : (opts.year ?? currentYear)
  const ordering = opts.ordering ?? 'optimistic'
  const displayCurrency = opts.displayCurrency ?? 'USD'
  const usdToChf = opts.usdToChf ?? null
  const fxRateForOpening = ctx?.usdToChf ?? usdToChf ?? null

  const bookPortfolio = withResolvedDepositAmounts(portfolio, ctx)
  const assumptionNote = liquidityAssumptionNote(ordering)
  const holdingsById = new Map(bookPortfolio.holdings.map((h) => [h.id, h]))

  let windowStart: string
  let windowEnd: string
  let startBalanceUsd: number
  let title: string

  if (column === 'now') {
    windowStart = todayIso
    windowEnd = `${currentYear}-12-31`
    startBalanceUsd = openingCashUsd(bookPortfolio, fxRateForOpening)
    title = `Cash — rest of ${currentYear}`
  } else {
    windowStart = `${year}-01-01`
    windowEnd = `${year}-12-31`
    startBalanceUsd = timelineStartBalanceUsd(
      bookPortfolio,
      scenarios,
      year,
      currentYear,
      fxRateForOpening,
    )
    title = `Cash — ${year}`
  }

  const drafts = buildDraftFlows(
    portfolio,
    bookPortfolio,
    scenarios,
    year,
    currentYear,
    column,
    ctx,
  )
  const dated = resolveFlowDates(drafts, windowStart, windowEnd, year, ordering)

  let balance = startBalanceUsd
  const lines: CashTimelineLine[] = []
  let firstDeficit: CashLiquidityTimeline['firstDeficit'] = null

  for (const resolved of dated) {
    const { flow, date } = resolved
    const dateLabel = dateLabelForResolved(resolved, windowEnd)
    if (flow.kind === 'deposit') {
      if (flow.needsFx) {
        lines.push({
          date,
          dateLabel,
          label: `${flow.label} — needs FX`,
          signedUsd: 0,
          needsFx: true,
          balanceAfterUsd: balance,
        })
        continue
      }
      const signedUsd = flow.usd ?? 0
      balance += signedUsd
      const deficit = balance < 0
      const shortfallUsd = deficit ? Math.abs(balance) : undefined
      if (deficit && !firstDeficit) {
        firstDeficit = { dateLabel, shortfallUsd: shortfallUsd! }
      }
      lines.push({
        date,
        dateLabel,
        label: flow.label,
        signedUsd,
        balanceAfterUsd: balance,
        isDeficit: deficit,
        shortfallUsd,
      })
      continue
    }

    const signedUsd = flow.usd
    balance += signedUsd
    const deficit = balance < 0
    const shortfallUsd = deficit ? Math.abs(balance) : undefined
    if (deficit && !firstDeficit) {
      firstDeficit = { dateLabel, shortfallUsd: shortfallUsd! }
    }
    const holding = holdingsById.get(flow.action.holdingId)
    const priceLabel =
      holding != null
        ? buildActionPriceLabel(
            flow.action,
            holding,
            scenarios,
            currentYear,
            displayCurrency,
            usdToChf,
          )
        : undefined
    lines.push({
      date,
      dateLabel,
      label: flow.label,
      priceLabel,
      signedUsd,
      balanceAfterUsd: balance,
      isDeficit: deficit,
      shortfallUsd,
    })
  }

  const endBalanceUsd = cashAtYear(bookPortfolio, year, scenarios, currentYear)

  return {
    title,
    assumptionNote,
    startBalanceUsd,
    endBalanceUsd,
    lines,
    firstDeficit,
    emptyMessage: 'No planned flows this year',
  }
}

/** Format signed USD as display currency string with sign. */
export function formatTimelineSigned(
  signedUsd: number,
  _displayCurrency: DisplayCurrency,
  _usdToChf: number | null,
  fmt: (v: number) => string,
): string {
  const mag = Math.abs(signedUsd)
  const shown = fmt(mag)
  if (signedUsd > 0) return `+${shown}`
  if (signedUsd < 0) return `−${shown}`
  return shown
}