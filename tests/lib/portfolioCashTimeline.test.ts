import { describe, expect, it } from 'vitest'
import { buildCashLiquidityTimeline } from '../../src/lib/portfolioCashTimeline'
import {
  cashAtYear,
  newAction,
  newHolding,
  newOpeningDeposit,
  newPortfolio,
  normalizePortfolioCashModel,
} from '../../src/lib/portfolio'
import type { SavedScenario } from '../../src/types'

const currentYear = 2026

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

describe('buildCashLiquidityTimeline', () => {
  it('orders deposits and sells before buys (optimistic)', () => {
    const sc = scenario()
    const h = { ...newHolding('AAA'), id: 'h1', scenarioId: sc.id, sharesHeld: 0 }
    const p = normalizePortfolioCashModel({
      ...newPortfolio('P'),
      deposits: [
        newOpeningDeposit(100_000, currentYear),
        { id: 'd2', year: currentYear, amount: 20_000, source: 'fixed' },
      ],
      holdings: [h],
      actions: [
        { ...newAction('buy', h.id, currentYear), shares: 10, price: 100 },
        { ...newAction('sell', h.id, currentYear), shares: 5, price: 100 },
      ],
    })

    const tl = buildCashLiquidityTimeline(p, [sc], {
      column: 'now',
      currentYear,
      todayIso: `${currentYear}-06-01`,
    })

    const kinds = tl.lines.map((l) =>
      l.label.startsWith('Planned deposit')
        ? 'deposit'
        : l.label.startsWith('Sell')
          ? 'sell'
          : 'buy',
    )
    const depIdx = kinds.indexOf('deposit')
    const sellIdx = kinds.indexOf('sell')
    const buyIdx = kinds.indexOf('buy')
    expect(depIdx).toBeGreaterThanOrEqual(0)
    expect(sellIdx).toBeGreaterThan(depIdx)
    expect(buyIdx).toBeGreaterThan(sellIdx)
    expect(tl.lines.every((l) => l.dateLabel.includes('(assumed)'))).toBe(true)
  })

  it('flags negative running balance with shortfall', () => {
    const sc = scenario()
    const h = { ...newHolding('AAA'), id: 'h1', scenarioId: sc.id, sharesHeld: 0 }
    const p = normalizePortfolioCashModel({
      ...newPortfolio('P'),
      deposits: [newOpeningDeposit(5_000, currentYear)],
      holdings: [h],
      actions: [{ ...newAction('buy', h.id, currentYear), shares: 100, price: 100 }],
    })

    const tl = buildCashLiquidityTimeline(p, [sc], {
      column: 'now',
      currentYear,
      todayIso: `${currentYear}-01-15`,
    })

    const buyLine = tl.lines.find((l) => l.label.startsWith('Buy'))
    expect(buyLine?.isDeficit).toBe(true)
    expect(buyLine?.shortfallUsd).toBe(5_000)
    expect(tl.firstDeficit?.shortfallUsd).toBe(5_000)
  })

  it('includes opening cash as first ledger line for the year column', () => {
    const sc = scenario()
    const p = normalizePortfolioCashModel({
      ...newPortfolio('P'),
      deposits: [newOpeningDeposit(5_000, currentYear)],
      holdings: [],
      actions: [],
    })

    const tl = buildCashLiquidityTimeline(p, [sc], {
      column: 'year',
      year: currentYear,
      currentYear,
    })

    expect(tl.startBalanceUsd).toBe(cashAtYear(p, currentYear - 1, [sc], currentYear))
    expect(tl.lines[0]?.label).toBe('Opening cash')
    expect(tl.endBalanceUsd).toBe(cashAtYear(p, currentYear, [sc], currentYear))
  })

  it('reconciles end balance with cashAtYear for a future year column', () => {
    const sc = scenario()
    const h = { ...newHolding('AAA'), id: 'h1', scenarioId: sc.id, sharesHeld: 0 }
    const year = currentYear + 1
    const p = normalizePortfolioCashModel({
      ...newPortfolio('P'),
      deposits: [
        newOpeningDeposit(50_000, currentYear),
        { id: 'dy', year, amount: 10_000, source: 'fixed' },
      ],
      holdings: [h],
      actions: [{ ...newAction('buy', h.id, year), shares: 20, price: 50 }],
    })

    const tl = buildCashLiquidityTimeline(p, [sc], {
      column: 'year',
      year,
      currentYear,
    })

    expect(tl.startBalanceUsd).toBe(cashAtYear(p, year - 1, [sc], currentYear))
    expect(tl.endBalanceUsd).toBe(cashAtYear(p, year, [sc], currentYear))
  })

  it('shows needs FX for surplus deposit without rate', () => {
    const p = normalizePortfolioCashModel({
      ...newPortfolio('P'),
      deposits: [
        newOpeningDeposit(10_000, currentYear),
        {
          id: 'sur',
          year: currentYear,
          amount: 0,
          source: 'surplus',
          surplusScenarioId: 'sc1',
          surplusPercent: 50,
        },
      ],
      holdings: [],
      actions: [],
    })

    const tl = buildCashLiquidityTimeline(p, [], {
      column: 'now',
      currentYear,
      todayIso: `${currentYear}-03-01`,
      ctx: { incomeCostLines: [], usdToChf: null },
    })

    expect(tl.lines.some((l) => l.needsFx && l.label.includes('needs FX'))).toBe(true)
  })

  it('returns empty message when no flows', () => {
    const p = normalizePortfolioCashModel({
      ...newPortfolio('P'),
      deposits: [newOpeningDeposit(10_000, currentYear)],
      holdings: [],
      actions: [],
    })

    const tl = buildCashLiquidityTimeline(p, [], {
      column: 'now',
      currentYear,
      todayIso: `${currentYear}-03-01`,
    })

    expect(tl.lines).toHaveLength(0)
    expect(tl.emptyMessage).toBe('No planned flows this year')
  })
})