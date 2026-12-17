import type {
  DisplayCurrency,
  PortfolioAction,
  PortfolioDeposit,
  SavedPortfolio,
  SavedScenario,
} from '../types'
import {
  actionTradePrice,
  cashAtYear,
  getActions,
  getDeposits,
  holdingDisplayName,
  lastExplicitDepositYear,
  openingCashUsd,
  remainingDepositAmount,
  resolveDepositAmount,
  resolvePerpetualYearlyAmount,
  normalizePlanMonth,
  isoDateForPlanMonth,
  type DepositResolveContext,
} from './portfolio'

export type CashTimelineColumn = 'now' | 'year'

export type CashTimelineLine = {
  /** ISO calendar date (synthetic). */
  date: string
  dateLabel: string
  label: string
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

function depositAmountUsdForYear(
  d: PortfolioDeposit,
  currentYear: number,
  ctx?: DepositResolveContext | null,
): { usd: number; needsFx: boolean } {
  if (depositNeedsFx(d, ctx)) {
    return { usd: 0, needsFx: true }
  }
  if (d.isOpening) return { usd: 0, needsFx: false }
  if (d.year === currentYear) {
    return { usd: remainingDepositAmount(d, ctx), needsFx: false }
  }
  return { usd: resolveDepositAmount(d, ctx), needsFx: false }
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

function assignAssumedDates(
  flows: DraftFlow[],
  windowStart: string,
  windowEnd: string,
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

  const depDates = datesForTier(deposits, 0, 3)
  const sellDates = datesForTier(sells, 1, 3)
  const buyDates = datesForTier(buys, 2, 3)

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
): { flow: DraftFlow; date: string; assumed: boolean }[] {
  const dated: { flow: DraftFlow; date: string; assumed: boolean }[] = []
  const noMonth: DraftFlow[] = []
  for (const flow of flows) {
    const explicit = explicitFlowDate(flow, year)
    if (explicit) {
      dated.push({ flow, date: explicit, assumed: false })
    } else {
      noMonth.push(flow)
    }
  }
  for (const { flow, date } of assignAssumedDates(noMonth, windowStart, windowEnd)) {
    dated.push({ flow, date, assumed: true })
  }
  const tierOrder = (f: DraftFlow) => (f.kind === 'deposit' ? 0 : f.kind === 'sell' ? 1 : 2)
  dated.sort((a, b) => {
    const byDate = a.date.localeCompare(b.date)
    if (byDate !== 0) return byDate
    const byTier = tierOrder(a.flow) - tierOrder(b.flow)
    if (byTier !== 0) return byTier
    return a.flow.sortKey.localeCompare(b.flow.sortKey)
  })
  return dated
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

function buildDraftFlows(
  portfolio: SavedPortfolio,
  scenarios: SavedScenario[],
  year: number,
  currentYear: number,
  column: CashTimelineColumn,
  ctx?: DepositResolveContext | null,
): DraftFlow[] {
  const flows: DraftFlow[] = []

  const openingRow = getDeposits(portfolio).find((d) => d.isOpening && d.year === year)
  if (column === 'year' && openingRow && !depositNeedsFx(openingRow, ctx)) {
    const usd = openingCashUsd(portfolio, ctx?.usdToChf ?? null)
    if (usd > 0) {
      flows.push({
        kind: 'deposit',
        sortKey: `deposit:${openingRow.id}:opening`,
        id: openingRow.id,
        label: 'Opening cash',
        deposit: openingRow,
        perpetual: false,
        usd,
        needsFx: false,
      })
    }
  } else if (column === 'year' && openingRow && depositNeedsFx(openingRow, ctx)) {
    flows.push({
      kind: 'deposit',
      sortKey: `deposit:${openingRow.id}:opening`,
      id: openingRow.id,
      label: 'Opening cash',
      deposit: openingRow,
      perpetual: false,
      usd: null,
      needsFx: true,
    })
  }

  for (const d of getDeposits(portfolio)) {
    if (d.isOpening) continue
    if (d.year !== year) continue
    const { usd, needsFx } = depositAmountUsdForYear(d, currentYear, ctx)
    if (!needsFx && !(usd > 0)) continue
    flows.push({
      kind: 'deposit',
      sortKey: `deposit:${d.id}`,
      id: d.id,
      label: describeDepositLabel(d, false, year),
      deposit: d,
      perpetual: false,
      usd: needsFx ? null : usd,
      needsFx,
    })
  }

  const perp = perpetualAmountUsdForYear(portfolio, year, ctx)
  if (perp.needsFx || perp.usd > 0) {
    flows.push({
      kind: 'deposit',
      sortKey: 'deposit:perpetual',
      id: 'perpetual',
      label: describeDepositLabel(null, true, year),
      deposit: null,
      perpetual: true,
      usd: perp.needsFx ? null : perp.usd,
      needsFx: perp.needsFx,
    })
  }

  const holdingsById = new Map(portfolio.holdings.map((h) => [h.id, h]))
  const sells: DraftFlow[] = []
  const buys: DraftFlow[] = []
  for (const a of getActions(portfolio)) {
    if (a.year !== year || !(a.shares > 0)) continue
    const holding = holdingsById.get(a.holdingId)
    const name = holding ? holdingDisplayName(holding) : 'Position'
    const signed = actionSignedUsd(a, portfolio, scenarios, currentYear)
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
  },
): CashLiquidityTimeline {
  const currentYear = opts.currentYear ?? new Date().getFullYear()
  const todayIso = opts.todayIso ?? formatIso(new Date())
  const ctx = opts.ctx ?? null
  const column = opts.column
  const year = column === 'now' ? currentYear : (opts.year ?? currentYear)

  const assumptionNote =
    'Optional Month on deposits and planned trades uses the 15th of that month. Rows without a month keep optimistic ordering (deposits and sells before buys) with illustrative dates marked (assumed). Yearly cash totals are unchanged; only ledger ordering uses the month.'

  let windowStart: string
  let windowEnd: string
  let startBalanceUsd: number
  let title: string

  if (column === 'now') {
    windowStart = todayIso
    windowEnd = `${currentYear}-12-31`
    startBalanceUsd = openingCashUsd(portfolio, ctx?.usdToChf ?? null)
    title = `Cash — rest of ${currentYear}`
  } else {
    windowStart = `${year}-01-01`
    windowEnd = `${year}-12-31`
    startBalanceUsd = cashAtYear(portfolio, year - 1, scenarios, currentYear)
    title = `Cash — ${year}`
  }

  const drafts = buildDraftFlows(portfolio, scenarios, year, currentYear, column, ctx)
  const dated = resolveFlowDates(drafts, windowStart, windowEnd, year)

  let balance = startBalanceUsd
  const lines: CashTimelineLine[] = []
  let firstDeficit: CashLiquidityTimeline['firstDeficit'] = null

  for (const { flow, date, assumed } of dated) {
    const dateLabel = assumed ? assumedDateLabel(date) : date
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
    lines.push({
      date,
      dateLabel,
      label: flow.label,
      signedUsd,
      balanceAfterUsd: balance,
      isDeficit: deficit,
      shortfallUsd,
    })
  }

  let endBalanceUsd = balance
  if (column === 'year') {
    endBalanceUsd = cashAtYear(portfolio, year, scenarios, currentYear)
  }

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