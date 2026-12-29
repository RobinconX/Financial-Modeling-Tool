import type {
  CashflowCadence,
  CashflowKind,
  CashflowLine,
  CashflowScenario,
  IncomeCostState,
  MoneyEditField,
  SavingsAccount,
  WorkingBalanceDraw,
} from '../types'
import {
  type OpeningCashHint,
  openingCashActualsRepair,
  openingCashFromSavings,
} from './savings'

export const INCOME_COST_CURRENCY = 'CHF' as const
export const DEFAULT_SCENARIO_NAME = 'Base'

export type SortKey = 'name' | 'monthly' | 'yearly'
export type SortDir = 'asc' | 'desc'

/** Default Budget position table order: largest amount first. */
export type CashflowTableSort = { key: SortKey; dir: SortDir }

export const DEFAULT_CASHFLOW_TABLE_SORT: CashflowTableSort = {
  key: 'yearly',
  dir: 'desc',
}

export function parseCashflowTableSort(raw: unknown): CashflowTableSort {
  if (raw == null || typeof raw !== 'object') return { ...DEFAULT_CASHFLOW_TABLE_SORT }
  const o = raw as Record<string, unknown>
  const key: SortKey =
    o.key === 'name' || o.key === 'monthly' || o.key === 'yearly'
      ? o.key
      : DEFAULT_CASHFLOW_TABLE_SORT.key
  const dir: SortDir = o.dir === 'asc' || o.dir === 'desc' ? o.dir : DEFAULT_CASHFLOW_TABLE_SORT.dir
  return { key, dir }
}

export type ScenarioTotals = {
  scenarioId: string
  costRecurringYearly: number
  costOneTimeYearly: number
  costYearly: number
  costMonthly: number
  incomeRecurringYearly: number
  incomeOneTimeYearly: number
  incomeYearly: number
  incomeMonthly: number
  netYearly: number
  netMonthly: number
}

export function monthlyFromYearly(yearly: number): number {
  if (!Number.isFinite(yearly)) return 0
  return yearly / 12
}

export function yearlyFromMonthly(monthly: number): number {
  if (!Number.isFinite(monthly)) return 0
  return monthly * 12
}

export function newScenario(
  name: string,
  sortOrder: number,
  year?: number,
): CashflowScenario {
  const y =
    year != null && Number.isFinite(year)
      ? Math.floor(year)
      : new Date().getFullYear()
  return {
    id: crypto.randomUUID(),
    name: name.trim() || DEFAULT_SCENARIO_NAME,
    sortOrder,
    year: y,
  }
}

/** Label for pickers: "2025 · Base". */
export function scenarioDisplayName(s: CashflowScenario): string {
  const y = Number.isFinite(s.year) ? s.year : new Date().getFullYear()
  const n = s.name.trim() || DEFAULT_SCENARIO_NAME
  return `${y} · ${n}`
}

/** True when a saved id points at a Budget scenario that no longer exists. */
export function isStaleIncomeCostScenarioId(
  scenarioId: string | null | undefined,
  scenarios: CashflowScenario[],
): boolean {
  if (!scenarioId) return false
  return !scenarios.some((s) => s.id === scenarioId)
}

export function newCashflowLine(
  scenarioId: string,
  kind: CashflowKind,
  cadence: CashflowCadence = 'recurring',
): CashflowLine {
  return {
    id: crypto.randomUUID(),
    scenarioId,
    kind,
    name: '',
    detail: '',
    cadence,
    yearlyAmount: 0,
    lastEdited: 'monthly',
    months: [],
  }
}

/** Valid calendar month 1–12, else null. */
export function normalizeMonth(v: unknown): number | null {
  if (v == null || v === '') return null
  const n = Math.floor(Number(v))
  if (!Number.isFinite(n) || n < 1 || n > 12) return null
  return n
}

export const MONTH_LABELS = [
  'Jan',
  'Feb',
  'Mar',
  'Apr',
  'May',
  'Jun',
  'Jul',
  'Aug',
  'Sep',
  'Oct',
  'Nov',
  'Dec',
] as const

/** Sorted unique calendar months 1–12 from storage or UI. */
export function normalizeMonths(v: unknown): number[] {
  if (!Array.isArray(v)) return []
  const set = new Set<number>()
  for (const item of v) {
    const m = normalizeMonth(item)
    if (m != null) set.add(m)
  }
  return [...set].sort((a, b) => a - b)
}

export function paymentMonths(line: CashflowLine): number[] {
  return normalizeMonths(line.months)
}

export function isMonthlyPayment(line: CashflowLine): boolean {
  return paymentMonths(line).length === 0
}

/** Collapsed payment control label, e.g. "Monthly" or "Jan, Apr, Jul, Nov". */
export function formatPaymentScheduleSummary(months: number[]): string {
  const sorted = normalizeMonths(months)
  if (sorted.length === 0) return 'Monthly'
  return sorted.map((m) => MONTH_LABELS[m - 1]).join(', ')
}

/**
 * Positive CHF amount this line contributes in calendar month `month` (1–12).
 * Kind is not applied here — caller splits income vs cost.
 *
 * - no selected months → yearly÷12 every month
 * - selected months → equal split yearly/N; remainder on last selected month
 */
export function amountInMonth(line: CashflowLine, month: number): number {
  if (!(month >= 1 && month <= 12)) return 0
  const amt = line.yearlyAmount > 0 && Number.isFinite(line.yearlyAmount) ? line.yearlyAmount : 0
  if (!(amt > 0)) return 0

  const selected = paymentMonths(line)
  if (selected.length === 0) return monthlyFromYearly(amt)

  const idx = selected.indexOf(month)
  if (idx < 0) return 0

  const n = selected.length
  const totalCents = Math.round(amt * 100)
  const baseCents = Math.floor(totalCents / n)
  const remainderCents = totalCents - baseCents * n
  const cents = idx === n - 1 ? baseCents + remainderCents : baseCents
  return cents / 100
}

export type MonthlyCashflowPoint = {
  month: number
  label: string
  income: number
  cost: number
  net: number
  /** Cumulative Budget working balance (budget lines only; no draws) */
  balance: number
  /** Sum of informative working-balance draws this month */
  draw: number
  /** Cumulative balance after draws */
  balanceAfterDraws: number
}

export function emptyMonthAmounts(): number[] {
  return Array.from({ length: 12 }, () => 0)
}

export function normalizeAmounts12(raw: unknown): number[] {
  const out = emptyMonthAmounts()
  if (!Array.isArray(raw)) return out
  for (let i = 0; i < 12; i++) {
    const n = Number(raw[i])
    out[i] = Number.isFinite(n) && n > 0 ? n : 0
  }
  return out
}

export function newWorkingBalanceDraw(
  scenarioId: string,
  sortOrder = 0,
): WorkingBalanceDraw {
  return {
    id: crypto.randomUUID(),
    scenarioId,
    name: '',
    sortOrder,
    amounts: emptyMonthAmounts(),
  }
}

export function drawsForScenario(
  draws: WorkingBalanceDraw[],
  scenarioId: string,
): WorkingBalanceDraw[] {
  return draws
    .filter((d) => d.scenarioId === scenarioId)
    .sort((a, b) => a.sortOrder - b.sortOrder || a.name.localeCompare(b.name))
}

export function drawAmountInMonth(draw: WorkingBalanceDraw, month: number): number {
  if (!(month >= 1 && month <= 12)) return 0
  const n = draw.amounts[month - 1]
  return Number.isFinite(n) && n > 0 ? n : 0
}

/**
 * Jan–Dec inflows/outflows from budget lines, plus optional informative draws.
 * `openingBalance` is prior-year Dec after draws (budget chain) or Savings Cash year-end.
 * `balance` ignores draws; `balanceAfterDraws` subtracts them.
 */
export function buildMonthlySchedule(
  lines: CashflowLine[],
  scenarioId: string,
  draws: WorkingBalanceDraw[] = [],
  openingBalance = 0,
): MonthlyCashflowPoint[] {
  const ys = linesForScenario(lines, scenarioId)
  const ds = drawsForScenario(draws, scenarioId)
  const open =
    Number.isFinite(openingBalance) && openingBalance > 0 ? openingBalance : 0
  const points: MonthlyCashflowPoint[] = []
  let balance = open
  let balanceAfterDraws = open
  for (let month = 1; month <= 12; month++) {
    let income = 0
    let cost = 0
    for (const l of ys) {
      const a = amountInMonth(l, month)
      if (!(a > 0)) continue
      if (l.kind === 'income') income += a
      else cost += a
    }
    let draw = 0
    for (const d of ds) {
      draw += drawAmountInMonth(d, month)
    }
    const net = income - cost
    balance += net
    balanceAfterDraws += net - draw
    points.push({
      month,
      label: MONTH_LABELS[month - 1]!,
      income,
      cost,
      net,
      balance,
      draw,
      balanceAfterDraws,
    })
  }
  return points
}

/** Budget Monthly opening seed: positive finite CHF only (matches `buildMonthlySchedule`). */
export function normalizeMonthlyOpeningBalance(openingBalance: number): number {
  return Number.isFinite(openingBalance) && openingBalance > 0 ? openingBalance : 0
}

/** Single budget scenario for a calendar year; lowest `sortOrder` wins ties. */
export function scenarioForCalendarYear(
  scenarios: CashflowScenario[],
  year: number,
): CashflowScenario | null {
  const y = Math.floor(year)
  if (!Number.isFinite(y)) return null
  const matches = scenarios.filter((s) => Math.floor(s.year) === y)
  if (matches.length === 0) return null
  return [...matches].sort(
    (a, b) => a.sortOrder - b.sortOrder || a.name.localeCompare(b.name),
  )[0]!
}

export function yearEndAfterDrawsForScenario(
  lines: CashflowLine[],
  draws: WorkingBalanceDraw[],
  scenarioId: string,
  openingBalance: number,
): number {
  const sched = buildMonthlySchedule(lines, scenarioId, draws, openingBalance)
  return sched[11]?.balanceAfterDraws ?? 0
}

export type OpeningCashForMonthly = {
  balance: number
  hint: OpeningCashHint | null
  /** Muted subtitle when opening is resolved (budget chain or savings). */
  sourceHint?: string
}

/**
 * Opening cash for Budget → Monthly: prior calendar year's Dec **after draws**
 * when a budget scenario exists for that year (recursive chain); else Savings
 * Cash year-end actuals for the year before `scenarioYear`.
 */
export function openingCashForMonthlyScenario(
  scenarios: CashflowScenario[],
  lines: CashflowLine[],
  draws: WorkingBalanceDraw[],
  savingsAccounts: SavingsAccount[],
  scenarioYear: number,
): OpeningCashForMonthly {
  const priorYear = Math.floor(scenarioYear) - 1
  const priorScenario = scenarioForCalendarYear(scenarios, priorYear)
  if (priorScenario) {
    const inner = openingCashForMonthlyScenario(
      scenarios,
      lines,
      draws,
      savingsAccounts,
      priorScenario.year,
    )
    const afterDraws = yearEndAfterDrawsForScenario(
      lines,
      draws,
      priorScenario.id,
      inner.balance,
    )
    return {
      balance: normalizeMonthlyOpeningBalance(afterDraws),
      hint: null,
      sourceHint: `From ${priorYear} budget (after draws)`,
    }
  }
  const savings = openingCashFromSavings(savingsAccounts, scenarioYear)
  return {
    balance: savings.balance,
    hint: savings.hint,
    sourceHint: savings.hint ? undefined : 'From Savings actuals',
  }
}

/** Savings repair link only when opening falls back to actuals (no prior-year budget). */
export function openingCashActualsRepairForMonthly(
  scenarios: CashflowScenario[],
  savingsAccounts: SavingsAccount[],
  scenarioYear: number,
) {
  const priorYear = Math.floor(scenarioYear) - 1
  if (scenarioForCalendarYear(scenarios, priorYear)) return null
  return openingCashActualsRepair(savingsAccounts, scenarioYear)
}

export function emptyIncomeCostState(): IncomeCostState {
  const base = newScenario(DEFAULT_SCENARIO_NAME, 0)
  return { version: 3, scenarios: [base], lines: [], draws: [] }
}

export function sortedScenarios(scenarios: CashflowScenario[]): CashflowScenario[] {
  return [...scenarios].sort(
    (a, b) => a.sortOrder - b.sortOrder || a.name.localeCompare(b.name),
  )
}

export function linesForScenario(lines: CashflowLine[], scenarioId: string): CashflowLine[] {
  return lines.filter((l) => l.scenarioId === scenarioId)
}

export function lineMonthly(line: CashflowLine): number {
  return monthlyFromYearly(line.yearlyAmount)
}

export function sortLines(
  lines: CashflowLine[],
  key: SortKey,
  dir: SortDir,
): CashflowLine[] {
  const mul = dir === 'asc' ? 1 : -1
  return [...lines].sort((a, b) => {
    if (key === 'name') {
      return mul * a.name.localeCompare(b.name, undefined, { sensitivity: 'base' })
    }
    if (key === 'monthly') {
      return mul * (lineMonthly(a) - lineMonthly(b))
    }
    return mul * (a.yearlyAmount - b.yearlyAmount)
  })
}

/** Same row order as Budget Income/Cost tables (recurring block, then one-time). */
export function orderedLinesForBudgetTable(
  lines: CashflowLine[],
  scenarioId: string,
  kind: CashflowKind,
  sort: CashflowTableSort,
): CashflowLine[] {
  const kindLines = lines.filter((l) => l.kind === kind && l.scenarioId === scenarioId)
  const { key, dir } = sort
  const recurring = sortLines(
    kindLines.filter((l) => l.cadence === 'recurring'),
    key,
    dir,
  )
  const oneTime = sortLines(
    kindLines.filter((l) => l.cadence === 'one-time'),
    key,
    dir,
  )
  return [...recurring, ...oneTime]
}

export function setAmountFromMonthly(line: CashflowLine, monthly: number): CashflowLine {
  const m = Number.isFinite(monthly) && monthly >= 0 ? monthly : 0
  return {
    ...line,
    yearlyAmount: yearlyFromMonthly(m),
    lastEdited: 'monthly' as MoneyEditField,
  }
}

export function setAmountFromYearly(line: CashflowLine, yearly: number): CashflowLine {
  const y = Number.isFinite(yearly) && yearly >= 0 ? yearly : 0
  return {
    ...line,
    yearlyAmount: y,
    lastEdited: 'yearly' as MoneyEditField,
  }
}

export function scenarioTotals(lines: CashflowLine[], scenarioId: string): ScenarioTotals {
  const ys = linesForScenario(lines, scenarioId)
  let costRecurringYearly = 0
  let costOneTimeYearly = 0
  let incomeRecurringYearly = 0
  let incomeOneTimeYearly = 0

  for (const l of ys) {
    const amt = l.yearlyAmount > 0 ? l.yearlyAmount : 0
    if (l.kind === 'cost') {
      if (l.cadence === 'one-time') costOneTimeYearly += amt
      else costRecurringYearly += amt
    } else if (l.cadence === 'one-time') incomeOneTimeYearly += amt
    else incomeRecurringYearly += amt
  }

  const costYearly = costRecurringYearly + costOneTimeYearly
  const incomeYearly = incomeRecurringYearly + incomeOneTimeYearly

  return {
    scenarioId,
    costRecurringYearly,
    costOneTimeYearly,
    costYearly,
    costMonthly: monthlyFromYearly(costRecurringYearly),
    incomeRecurringYearly,
    incomeOneTimeYearly,
    incomeYearly,
    incomeMonthly: monthlyFromYearly(incomeRecurringYearly),
    netYearly: incomeYearly - costYearly,
    netMonthly: monthlyFromYearly(incomeRecurringYearly - costRecurringYearly),
  }
}

/** Clone all lines + draws from source into a new scenario (new ids). */
export function copyScenarioAsNew(
  scenarios: CashflowScenario[],
  lines: CashflowLine[],
  fromScenarioId: string,
  newName: string,
  year?: number,
  draws: WorkingBalanceDraw[] = [],
): {
  scenarios: CashflowScenario[]
  lines: CashflowLine[]
  draws: WorkingBalanceDraw[]
  newScenario: CashflowScenario
} {
  const maxOrder = scenarios.reduce((m, s) => Math.max(m, s.sortOrder), -1)
  const source = scenarios.find((s) => s.id === fromScenarioId)
  const y =
    year != null && Number.isFinite(year)
      ? Math.floor(year)
      : (source?.year ?? new Date().getFullYear()) + 1
  const created = newScenario(newName, maxOrder + 1, y)
  const clones = linesForScenario(lines, fromScenarioId).map((l) => ({
    ...l,
    id: crypto.randomUUID(),
    scenarioId: created.id,
  }))
  const drawClones = drawsForScenario(draws, fromScenarioId).map((d) => ({
    ...d,
    id: crypto.randomUUID(),
    scenarioId: created.id,
    amounts: normalizeAmounts12(d.amounts),
  }))
  return {
    scenarios: [...scenarios, created],
    lines: [...lines, ...clones],
    draws: [...draws, ...drawClones],
    newScenario: created,
  }
}

export function reorderScenarios(
  scenarios: CashflowScenario[],
  orderedIds: string[],
): CashflowScenario[] {
  const byId = new Map(scenarios.map((s) => [s.id, s]))
  const next: CashflowScenario[] = []
  let order = 0
  for (const id of orderedIds) {
    const s = byId.get(id)
    if (s) {
      next.push({ ...s, sortOrder: order++ })
      byId.delete(id)
    }
  }
  for (const s of byId.values()) {
    next.push({ ...s, sortOrder: order++ })
  }
  return next
}

export function moveScenario(
  scenarios: CashflowScenario[],
  id: string,
  direction: 'up' | 'down',
): CashflowScenario[] {
  const sorted = sortedScenarios(scenarios)
  const i = sorted.findIndex((s) => s.id === id)
  if (i < 0) return scenarios
  const j = direction === 'up' ? i - 1 : i + 1
  if (j < 0 || j >= sorted.length) return scenarios
  const ids = sorted.map((s) => s.id)
  ;[ids[i], ids[j]] = [ids[j], ids[i]]
  return reorderScenarios(scenarios, ids)
}

export type SankeyNodeKind = 'income' | 'pool' | 'cost' | 'leftover' | 'gap'

export type SankeyNode = {
  /** Unique key used by Recharts */
  name: string
  /** Label drawn on the chart */
  displayName: string
  kind: SankeyNodeKind
  /** Optional note from the cashflow line (for tooltips) */
  note?: string
  /** Yearly CHF amount for this position (for tooltips) */
  yearlyAmount?: number
}

export type SankeyLink = {
  source: number
  target: number
  value: number
  /** Position-facing label for tooltips (prefer endpoint name) */
  positionName?: string
  note?: string
}

/**
 * Balanced 3-column flow:
 *   incomes (+ gap if underfunded) → Total income → costs + Left over
 * Values are CHF yearly. Guarantees inflow = outflow at the pool node.
 */
export type ScenarioSankeySort = {
  incomeSort?: CashflowTableSort
  costSort?: CashflowTableSort
}

export function buildScenarioSankeyData(
  lines: CashflowLine[],
  scenarioId: string,
  sankeySort: ScenarioSankeySort = {},
): { nodes: SankeyNode[]; links: SankeyLink[] } | null {
  const incomeSort = sankeySort.incomeSort ?? DEFAULT_CASHFLOW_TABLE_SORT
  const costSort = sankeySort.costSort ?? DEFAULT_CASHFLOW_TABLE_SORT

  const ys = linesForScenario(lines, scenarioId).filter((l) => l.yearlyAmount > 0)
  if (ys.length === 0) return null

  const incomes = orderedLinesForBudgetTable(lines, scenarioId, 'income', incomeSort).filter(
    (l) => l.yearlyAmount > 0,
  )
  const costs = orderedLinesForBudgetTable(lines, scenarioId, 'cost', costSort).filter(
    (l) => l.yearlyAmount > 0,
  )
  const totals = scenarioTotals(lines, scenarioId)
  if (totals.incomeYearly <= 0 && totals.costYearly <= 0) return null

  const nodes: SankeyNode[] = []
  const links: SankeyLink[] = []

  const addNode = (
    name: string,
    displayName: string,
    kind: SankeyNodeKind,
    extra?: { note?: string; yearlyAmount?: number },
  ) => {
    nodes.push({
      name,
      displayName,
      kind,
      note: extra?.note,
      yearlyAmount: extra?.yearlyAmount,
    })
    return nodes.length - 1
  }

  const lineLabel = (l: CashflowLine, fallback: string) => {
    const base = l.name.trim() || fallback
    return l.cadence === 'one-time' ? `${base} ★` : base
  }

  const lineNote = (l: CashflowLine) => {
    const n = l.detail?.trim()
    return n ? n : undefined
  }

  const poolIdx = addNode('pool', 'Total income', 'pool', {
    yearlyAmount: Math.max(totals.incomeYearly, totals.costYearly),
  })

  // Left → pool
  if (incomes.length === 0 && costs.length > 0) {
    const gapIdx = addNode('gap', 'Unfunded', 'gap', {
      yearlyAmount: totals.costYearly,
    })
    links.push({
      source: gapIdx,
      target: poolIdx,
      value: totals.costYearly,
      positionName: 'Unfunded',
    })
  } else {
    for (const inc of incomes) {
      const label = lineLabel(inc, 'Income')
      const i = addNode(`in-${inc.id}`, label, 'income', {
        note: lineNote(inc),
        yearlyAmount: inc.yearlyAmount,
      })
      links.push({
        source: i,
        target: poolIdx,
        value: inc.yearlyAmount,
        positionName: label,
        note: lineNote(inc),
      })
    }
    // If costs exceed income, top up the pool so outflows can balance
    if (totals.costYearly > totals.incomeYearly + 0.005) {
      const gap = totals.costYearly - totals.incomeYearly
      const gapIdx = addNode('gap', 'Unfunded', 'gap', { yearlyAmount: gap })
      links.push({
        source: gapIdx,
        target: poolIdx,
        value: gap,
        positionName: 'Unfunded',
      })
    }
  }

  // Pool → right (costs + leftover)
  for (const c of costs) {
    const label = lineLabel(c, 'Cost')
    const i = addNode(`out-${c.id}`, label, 'cost', {
      note: lineNote(c),
      yearlyAmount: c.yearlyAmount,
    })
    links.push({
      source: poolIdx,
      target: i,
      value: c.yearlyAmount,
      positionName: label,
      note: lineNote(c),
    })
  }

  const leftover = totals.incomeYearly - totals.costYearly
  if (leftover > 0.005) {
    const leftIdx = addNode('leftover', 'Left over', 'leftover', {
      yearlyAmount: leftover,
    })
    links.push({
      source: poolIdx,
      target: leftIdx,
      value: leftover,
      positionName: 'Left over',
    })
  }

  if (links.length === 0) return null
  return { nodes, links }
}
