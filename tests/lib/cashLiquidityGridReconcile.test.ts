import { describe, expect, it } from 'vitest'
import { formatMoney } from '../../src/lib/format'
import { toDisplay } from '../../src/lib/fx'
import type { CashflowLine, DisplayCurrency, SavedScenario } from '../../src/types'
import { buildCashLiquidityTimeline } from '../../src/lib/portfolioCashTimeline'
import {
  buildPortfolioGrid,
  cashAtYear,
  newAction,
  newHolding,
  newOpeningDeposit,
  newPortfolio,
  normalizePortfolioCashModel,
  openingCashUsd,
  withResolvedDepositAmounts,
} from '../../src/lib/portfolio'

const currentYear = 2026
const usdToChf = 0.9

const budgetLines: CashflowLine[] = [
  {
    id: 'i1',
    scenarioId: 'budget-1',
    kind: 'income',
    name: 'Salary',
    cadence: 'recurring',
    yearlyAmount: 120_000,
  },
  {
    id: 'c1',
    scenarioId: 'budget-1',
    kind: 'cost',
    name: 'Living',
    cadence: 'recurring',
    yearlyAmount: 40_000,
  },
]

function depositCtx() {
  return { incomeCostLines: budgetLines, usdToChf }
}

function scenario(overrides: Partial<SavedScenario> = {}): SavedScenario {
  const now = new Date().toISOString()
  return {
    id: 'sc1',
    symbol: 'AAA',
    name: 'Base case',
    companyName: 'AAA Inc',
    currency: 'USD',
    currentPrice: 10,
    currentMarketCap: 1_000_000,
    sharesOutstanding: null,
    instrumentType: null,
    mcapOverride: null,
    easyRows: [],
    advancedRows: [],
    createdAt: now,
    updatedAt: now,
    ...overrides,
  }
}

function portfolioFmt(
  usdBook: number,
  displayCurrency: DisplayCurrency,
  rate: number | null,
): string {
  return formatMoney(toDisplay(usdBook, displayCurrency, rate), displayCurrency)
}

function cashCellUsd(
  portfolio: ReturnType<typeof buildReconcilePortfolio>,
  year: number,
): number {
  const { book, scenarios } = portfolio
  const grid = buildPortfolioGrid(book, scenarios, currentYear, { throughYear: year + 1 })
  const idx = grid.years.indexOf(year)
  const cashRow = grid.rows.find((r) => r.kind === 'cash')
  expect(idx).toBeGreaterThanOrEqual(0)
  expect(cashRow?.values[idx]).toBeDefined()
  return cashRow!.values[idx] as number
}

function buildReconcilePortfolio() {
  const sc = scenario()
  const h = { ...newHolding('AAA'), id: 'h1', scenarioId: sc.id, sharesHeld: 0 }
  const raw = normalizePortfolioCashModel({
    ...newPortfolio('P'),
    deposits: [
      { ...newOpeningDeposit(90_000, currentYear), currency: 'CHF' as const },
      { id: 'd-usd', year: currentYear, amount: 5_000, source: 'fixed' as const },
      { id: 'd-chf', year: currentYear + 1, amount: 9_000, currency: 'CHF' as const, source: 'fixed' as const },
      {
        id: 'd-sur',
        year: currentYear + 1,
        amount: 0,
        source: 'surplus' as const,
        surplusScenarioId: 'budget-1',
        surplusPercent: 50,
      },
    ],
    holdings: [h],
    actions: [
      { ...newAction('buy', h.id, currentYear), shares: 10, price: 50 },
      { ...newAction('sell', h.id, currentYear + 1), shares: 5, price: 60 },
      { ...newAction('buy', h.id, currentYear + 1), shares: 2, price: 100 },
    ],
  })
  const ctx = depositCtx()
  const book = withResolvedDepositAmounts(raw, ctx)
  return { raw, book, scenarios: [sc], ctx, h }
}

function sumFlowUsd(tl: ReturnType<typeof buildCashLiquidityTimeline>): number {
  return tl.lines.filter((l) => !l.needsFx).reduce((s, l) => s + l.signedUsd, 0)
}

function assertTimelineMatchesGrid(
  p: ReturnType<typeof buildReconcilePortfolio>,
  columnYear: number,
  column: 'year' | 'now',
  displayCurrency: DisplayCurrency,
) {
  const { raw, scenarios, ctx } = p
  const tableUsd = cashCellUsd(p, columnYear)
  const tl = buildCashLiquidityTimeline(raw, scenarios, {
    column,
    year: column === 'year' ? columnYear : undefined,
    currentYear,
    todayIso: `${currentYear}-06-15`,
    ctx,
    ordering: 'optimistic',
    displayCurrency,
    usdToChf,
  })

  expect(tl.endBalanceUsd).toBeCloseTo(tableUsd, 6)
  expect(tl.startBalanceUsd + sumFlowUsd(tl)).toBeCloseTo(tl.endBalanceUsd, 6)
  if (tl.lines.length > 0) {
    expect(tl.lines[tl.lines.length - 1]!.balanceAfterUsd).toBeCloseTo(tl.endBalanceUsd, 6)
  }

  const fmt = (usd: number) => portfolioFmt(usd, displayCurrency, usdToChf)
  expect(fmt(tl.endBalanceUsd)).toBe(fmt(tableUsd))
  if (column === 'year' && columnYear > currentYear) {
    const prev = buildCashLiquidityTimeline(raw, scenarios, {
      column: 'year',
      year: columnYear - 1,
      currentYear,
      ctx,
      ordering: 'optimistic',
    })
    expect(tl.startBalanceUsd).toBeCloseTo(prev.endBalanceUsd, 6)
    expect(tl.startBalanceUsd).toBeCloseTo(cashCellUsd(p, columnYear - 1), 6)
  }
}

describe('cash liquidity timeline vs portfolio grid', () => {
  const fixture = buildReconcilePortfolio()

  it('CHF opening + USD/CHF/surplus deposits and trades reconcile 2026–2027 (USD display)', () => {
    assertTimelineMatchesGrid(fixture, currentYear, 'year', 'USD')
    assertTimelineMatchesGrid(fixture, currentYear + 1, 'year', 'USD')
  })

  it('same reconciliation in CHF display mode (formatting only)', () => {
    assertTimelineMatchesGrid(fixture, currentYear, 'year', 'CHF')
    assertTimelineMatchesGrid(fixture, currentYear + 1, 'year', 'CHF')
  })

  it('Now column Start matches opening / table Now; End matches current-year grid cell', () => {
    const { raw, book, scenarios, ctx } = fixture
    const tl = buildCashLiquidityTimeline(raw, scenarios, {
      column: 'now',
      currentYear,
      todayIso: `${currentYear}-06-15`,
      ctx,
    })
    const opening = openingCashUsd(book, usdToChf)
    expect(tl.startBalanceUsd).toBeCloseTo(opening, 6)
    expect(tl.endBalanceUsd).toBeCloseTo(cashCellUsd(fixture, currentYear), 6)
    expect(tl.startBalanceUsd + sumFlowUsd(tl)).toBeCloseTo(tl.endBalanceUsd, 6)
  })

  it('grid cash cells use same book as cashAtYear', () => {
    const { book, scenarios } = fixture
    for (const y of [currentYear, currentYear + 1]) {
      expect(cashCellUsd(fixture, y)).toBeCloseTo(
        cashAtYear(book, y, scenarios, currentYear),
        6,
      )
    }
  })
})