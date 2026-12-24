import { describe, expect, it } from 'vitest'
import { formatMoney } from '../../src/lib/format'
import { toDisplay } from '../../src/lib/fx'
import {
  buildCashLiquidityTimeline,
  formatTimelineSigned,
} from '../../src/lib/portfolioCashTimeline'
import {
  cashAtYear,
  newAction,
  newHolding,
  newOpeningDeposit,
  newPortfolio,
  normalizePortfolioCashModel,
  openingCashDisplay,
  openingCashUsd,
} from '../../src/lib/portfolio'
import type { DisplayCurrency, SavedScenario } from '../../src/types'

const currentYear = 2026
const usdToChf = 0.9

function depositCtx(rate: number | null) {
  return { incomeCostLines: [], usdToChf: rate }
}

/** Mirrors PortfolioValueTable `fmt`: USD book → display string. */
function portfolioFmt(
  usdBook: number,
  displayCurrency: DisplayCurrency,
  rate: number | null,
): string {
  return formatMoney(toDisplay(usdBook, displayCurrency, rate), displayCurrency)
}

function makeFmt(displayCurrency: DisplayCurrency, rate: number | null) {
  return (usdBook: number) => portfolioFmt(usdBook, displayCurrency, rate)
}

/** CashLiquidityTooltip balance lines: USD book passed through parent `fmt` once. */
function fmtBalLikeTooltip(usdBook: number, fmt: (v: number) => string): string {
  return fmt(usdBook)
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

describe('cash liquidity tooltip display (CHF)', () => {
  const chfOpeningPortfolio = () =>
    normalizePortfolioCashModel({
      ...newPortfolio('P'),
      deposits: [{ ...newOpeningDeposit(90_000, currentYear), currency: 'CHF' as const }],
      holdings: [],
      actions: [],
    })

  const usdOpeningPortfolio = () =>
    normalizePortfolioCashModel({
      ...newPortfolio('P'),
      deposits: [newOpeningDeposit(100_000, currentYear)],
      holdings: [],
      actions: [],
    })

  it('Start (now column) matches table Cash cell — CHF opening, CHF display', () => {
    const p = chfOpeningPortfolio()
    const fmt = makeFmt('CHF', usdToChf)
    const tl = buildCashLiquidityTimeline(p, [], {
      column: 'now',
      currentYear,
      todayIso: `${currentYear}-06-01`,
      displayCurrency: 'CHF',
      usdToChf,
      ctx: depositCtx(usdToChf),
    })

    const tableCashCell = fmt(openingCashUsd(p, usdToChf))
    const startShown = fmtBalLikeTooltip(tl.startBalanceUsd, fmt)

    expect(startShown).toBe(tableCashCell)
    expect(startShown).toBe(portfolioFmt(tl.startBalanceUsd, 'CHF', usdToChf))
    expect(openingCashDisplay(p, 'CHF', usdToChf)).toBe(90_000)
    expect(startShown).toBe(formatMoney(90_000, 'CHF'))
    // Double-FX would show ~81k CHF at rate 0.9
    expect(startShown).not.toBe(
      portfolioFmt(toDisplay(tl.startBalanceUsd, 'CHF', usdToChf), 'CHF', usdToChf),
    )
  })

  it('Start (now column) matches table Cash cell — USD opening, CHF display', () => {
    const p = usdOpeningPortfolio()
    const fmt = makeFmt('CHF', usdToChf)
    const tl = buildCashLiquidityTimeline(p, [], {
      column: 'now',
      currentYear,
      todayIso: `${currentYear}-06-01`,
      displayCurrency: 'CHF',
      usdToChf,
      ctx: depositCtx(usdToChf),
    })

    const tableCashCell = fmt(openingCashUsd(p, usdToChf))
    const startShown = fmtBalLikeTooltip(tl.startBalanceUsd, fmt)

    expect(startShown).toBe(tableCashCell)
    expect(startShown).toBe(formatMoney(90_000, 'CHF'))
  })

  it('End and running balance use single conversion via fmt', () => {
    const sc = scenario()
    const h = { ...newHolding('AAA'), id: 'h1', scenarioId: sc.id, sharesHeld: 0 }
    const year = currentYear
    const p = normalizePortfolioCashModel({
      ...newPortfolio('P'),
      deposits: [
        newOpeningDeposit(100_000, currentYear),
        { id: 'dy', year, amount: 10_000, source: 'fixed' },
      ],
      holdings: [h],
      actions: [{ ...newAction('buy', h.id, year), shares: 10, price: 100 }],
    })

    const fmt = makeFmt('CHF', usdToChf)
    const tl = buildCashLiquidityTimeline(p, [sc], {
      column: 'year',
      year,
      currentYear,
      displayCurrency: 'CHF',
      usdToChf,
      ctx: depositCtx(usdToChf),
    })

    const tableYearCash = fmt(cashAtYear(p, year, [sc], currentYear))
    const endShown = fmtBalLikeTooltip(tl.endBalanceUsd, fmt)
    expect(endShown).toBe(tableYearCash)
    expect(endShown).toBe(portfolioFmt(tl.endBalanceUsd, 'CHF', usdToChf))

    const lastLine = tl.lines[tl.lines.length - 1]
    expect(lastLine).toBeDefined()
    const runningShown = fmtBalLikeTooltip(lastLine!.balanceAfterUsd, fmt)
    expect(runningShown).toBe(portfolioFmt(lastLine!.balanceAfterUsd, 'CHF', usdToChf))
  })

  it('shortfall banner uses single conversion via fmt', () => {
    const sc = scenario()
    const h = { ...newHolding('AAA'), id: 'h1', scenarioId: sc.id, sharesHeld: 0 }
    const p = normalizePortfolioCashModel({
      ...newPortfolio('P'),
      deposits: [newOpeningDeposit(5_000, currentYear)],
      holdings: [h],
      actions: [{ ...newAction('buy', h.id, currentYear), shares: 100, price: 100 }],
    })

    const fmt = makeFmt('CHF', usdToChf)
    const tl = buildCashLiquidityTimeline(p, [sc], {
      column: 'now',
      currentYear,
      todayIso: `${currentYear}-01-15`,
      displayCurrency: 'CHF',
      usdToChf,
      ctx: depositCtx(usdToChf),
    })

    expect(tl.firstDeficit?.shortfallUsd).toBe(5_000)
    const shortfallShown = fmtBalLikeTooltip(tl.firstDeficit!.shortfallUsd, fmt)
    expect(shortfallShown).toBe(portfolioFmt(5_000, 'CHF', usdToChf))
    expect(shortfallShown).toBe(formatMoney(4_500, 'CHF'))
  })

  it('flow deltas use fmt once (formatTimelineSigned)', () => {
    const fmt = makeFmt('CHF', usdToChf)
    const signedUsd = 10_000
    const shown = formatTimelineSigned(signedUsd, 'CHF', usdToChf, fmt)
    expect(shown).toBe(`+${portfolioFmt(10_000, 'CHF', usdToChf)}`)
  })
})