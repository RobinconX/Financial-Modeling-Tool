import { describe, expect, it } from 'vitest'
import { buildCashLiquidityTimeline } from '../../src/lib/portfolioCashTimeline'
import {
  cashAtYear,
  isoDateForPlanMonth,
  newAction,
  newHolding,
  newOpeningDeposit,
  newPortfolio,
  normalizePortfolioCashModel,
  openingCashUsd,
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

  it('puts opening cash in Start header only for the year column (not a ledger row)', () => {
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

    expect(tl.startBalanceUsd).toBe(
      cashAtYear(p, currentYear - 1, [sc], currentYear) + openingCashUsd(p, null),
    )
    expect(tl.lines.some((l) => l.label === 'Opening cash')).toBe(false)
    expect(tl.endBalanceUsd).toBe(cashAtYear(p, currentYear, [sc], currentYear))
  })

  it('never emits Opening cash as a ledger row for any ordering mode', () => {
    const sc = scenario()
    const h = { ...newHolding('AAA'), id: 'h1', scenarioId: sc.id, sharesHeld: 0 }
    const p = normalizePortfolioCashModel({
      ...newPortfolio('P'),
      deposits: [
        newOpeningDeposit(50_000, currentYear),
        { id: 'd-plain', year: currentYear, amount: 2_000, source: 'fixed' },
      ],
      holdings: [h],
      actions: [
        { ...newAction('buy', h.id, currentYear), shares: 10, price: 100 },
        { ...newAction('sell', h.id, currentYear), shares: 5, price: 100 },
      ],
    })

    for (const ordering of ['optimistic', 'pessimistic', 'stated'] as const) {
      const tl = buildCashLiquidityTimeline(p, [sc], {
        column: 'year',
        year: currentYear,
        currentYear,
        ordering,
      })
      expect(tl.lines.some((l) => l.label === 'Opening cash')).toBe(false)
      expect(tl.startBalanceUsd).toBe(openingCashUsd(p, null))
    }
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

  it('sorts explicit months chronologically and labels them without (assumed)', () => {
    const sc = scenario()
    const h = { ...newHolding('AAA'), id: 'h1', scenarioId: sc.id, sharesHeld: 0 }
    const p = normalizePortfolioCashModel({
      ...newPortfolio('P'),
      deposits: [
        newOpeningDeposit(100_000, currentYear),
        { id: 'd-nov', year: currentYear, amount: 1_000, source: 'fixed', month: 11 },
        { id: 'd-mar', year: currentYear, amount: 1_000, source: 'fixed', month: 3 },
      ],
      holdings: [h],
      actions: [
        { ...newAction('buy', h.id, currentYear), shares: 1, price: 100, month: 6 },
        { ...newAction('sell', h.id, currentYear), shares: 1, price: 100 },
      ],
    })

    const tl = buildCashLiquidityTimeline(p, [sc], {
      column: 'year',
      year: currentYear,
      currentYear,
    })

    const mar = isoDateForPlanMonth(currentYear, 3)
    const jun = isoDateForPlanMonth(currentYear, 6)
    const nov = isoDateForPlanMonth(currentYear, 11)

    const dated = tl.lines.map((l) => l.dateLabel)
    expect(dated.filter((d) => d.includes('(assumed)')).length).toBeGreaterThan(0)
    expect(dated.indexOf(mar)).toBeLessThan(dated.indexOf(jun))
    expect(dated.indexOf(jun)).toBeLessThan(dated.indexOf(nov))
    expect(dated.includes(mar)).toBe(true)
    expect(dated.includes(jun)).toBe(true)
    expect(dated.includes(nov)).toBe(true)
  })

  it('orders deposits before buys on the same explicit month date', () => {
    const sc = scenario()
    const h = { ...newHolding('AAA'), id: 'h1', scenarioId: sc.id, sharesHeld: 0 }
    const p = normalizePortfolioCashModel({
      ...newPortfolio('P'),
      deposits: [
        newOpeningDeposit(50_000, currentYear),
        { id: 'd-jun', year: currentYear, amount: 10_000, source: 'fixed', month: 6 },
      ],
      holdings: [h],
      actions: [{ ...newAction('buy', h.id, currentYear), shares: 10, price: 100, month: 6 }],
    })

    const tl = buildCashLiquidityTimeline(p, [sc], {
      column: 'year',
      year: currentYear,
      currentYear,
    })

    const depIdx = tl.lines.findIndex((l) => l.label.startsWith('Planned deposit'))
    const buyIdx = tl.lines.findIndex((l) => l.label.startsWith('Buy'))
    expect(depIdx).toBeGreaterThanOrEqual(0)
    expect(buyIdx).toBeGreaterThan(depIdx)
    expect(tl.lines[depIdx]?.date).toBe(isoDateForPlanMonth(currentYear, 6))
  })

  it('keeps a past-month deposit on the Now ledger (matches remaining-deposit math)', () => {
    const p = normalizePortfolioCashModel({
      ...newPortfolio('P'),
      deposits: [
        newOpeningDeposit(10_000, currentYear),
        {
          id: 'd-past',
          year: currentYear,
          amount: 5_000,
          source: 'fixed',
          month: 2,
          alreadyDeposited: 0,
        },
      ],
      holdings: [],
      actions: [],
    })

    const tl = buildCashLiquidityTimeline(p, [], {
      column: 'now',
      currentYear,
      todayIso: `${currentYear}-06-01`,
    })

    expect(tl.lines.some((l) => l.label.startsWith('Planned deposit'))).toBe(true)
    expect(tl.lines.find((l) => l.label.startsWith('Planned deposit'))?.signedUsd).toBe(5_000)
  })

  it('orders buys before deposits and sells under pessimistic assumed dates', () => {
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
      ordering: 'pessimistic',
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
    expect(buyIdx).toBeGreaterThanOrEqual(0)
    expect(sellIdx).toBeGreaterThan(buyIdx)
    expect(depIdx).toBeGreaterThan(sellIdx)
    expect(tl.lines.every((l) => l.dateLabel.includes('(assumed)'))).toBe(true)
  })

  it('shows shortfall under pessimistic when optimistic path would not', () => {
    const sc = scenario()
    const h = { ...newHolding('AAA'), id: 'h1', scenarioId: sc.id, sharesHeld: 0 }
    const p = normalizePortfolioCashModel({
      ...newPortfolio('P'),
      deposits: [
        newOpeningDeposit(5_000, currentYear),
        { id: 'd2', year: currentYear, amount: 20_000, source: 'fixed' },
      ],
      holdings: [h],
      actions: [{ ...newAction('buy', h.id, currentYear), shares: 100, price: 100 }],
    })

    const optimistic = buildCashLiquidityTimeline(p, [sc], {
      column: 'now',
      currentYear,
      todayIso: `${currentYear}-01-15`,
      ordering: 'optimistic',
    })
    const pessimistic = buildCashLiquidityTimeline(p, [sc], {
      column: 'now',
      currentYear,
      todayIso: `${currentYear}-01-15`,
      ordering: 'pessimistic',
    })

    expect(optimistic.firstDeficit).toBeNull()
    expect(pessimistic.firstDeficit?.shortfallUsd).toBe(5_000)
  })

  it('places undated rows after dated rows in stated date mode', () => {
    const sc = scenario()
    const h = { ...newHolding('AAA'), id: 'h1', scenarioId: sc.id, sharesHeld: 0 }
    const p = normalizePortfolioCashModel({
      ...newPortfolio('P'),
      deposits: [
        newOpeningDeposit(100_000, currentYear),
        { id: 'd-mar', year: currentYear, amount: 1_000, source: 'fixed', month: 3 },
        { id: 'd-plain', year: currentYear, amount: 2_000, source: 'fixed' },
      ],
      holdings: [h],
      actions: [{ ...newAction('sell', h.id, currentYear), shares: 1, price: 100 }],
    })

    const tl = buildCashLiquidityTimeline(p, [sc], {
      column: 'year',
      year: currentYear,
      currentYear,
      ordering: 'stated',
    })

    const mar = isoDateForPlanMonth(currentYear, 3)
    const marIdx = tl.lines.findIndex((l) => l.dateLabel === mar)
    const yearOnlyIdx = tl.lines.findIndex((l) => l.dateLabel.includes('(year only)'))
    expect(marIdx).toBeGreaterThanOrEqual(0)
    expect(yearOnlyIdx).toBeGreaterThan(marIdx)
    expect(tl.lines.filter((l) => l.dateLabel.includes('(assumed)')).length).toBe(0)
    const tail = tl.lines.slice(yearOnlyIdx)
    expect(tail.length).toBeGreaterThanOrEqual(2)
    expect(tail.every((l) => l.dateLabel.endsWith('(year only)'))).toBe(true)
  })

  it('includes per-action price labels with auto tag when price is implicit', () => {
    const sc = scenario()
    const h = { ...newHolding('AAA'), id: 'h1', scenarioId: sc.id, sharesHeld: 0 }
    const p = normalizePortfolioCashModel({
      ...newPortfolio('P'),
      deposits: [newOpeningDeposit(50_000, currentYear)],
      holdings: [h],
      actions: [
        { ...newAction('buy', h.id, currentYear), shares: 2, price: 25 },
        { ...newAction('sell', h.id, currentYear), shares: 1 },
      ],
    })

    const tl = buildCashLiquidityTimeline(p, [sc], {
      column: 'year',
      year: currentYear,
      currentYear,
      ordering: 'optimistic',
      displayCurrency: 'USD',
    })

    const explicitBuy = tl.lines.find((l) => l.label.startsWith('Buy'))
    const autoSell = tl.lines.find((l) => l.label.startsWith('Sell'))
    expect(explicitBuy?.priceLabel).toBe('@ $25.00/sh')
    expect(autoSell?.priceLabel).toBe('@ $10.00/sh (auto)')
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