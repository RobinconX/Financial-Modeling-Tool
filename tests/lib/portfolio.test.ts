import { describe, expect, it } from 'vitest'
import {
  applyPortfolioValuesToTarget,
  buildPortfolioChartData,
  buildPortfolioGrid,
  cashAtYear,
  cashFromDeposits,
  depositContributionTowardCash,
  duplicateSurplusDepositKeys,
  clonePortfolio,
  compoundWithGrowthAndDeposits,
  computeHoldingValues,
  getOpeningCash,
  getPerpetualGrowthRate,
  getScenarioSharePriceByYear,
  holdingValueAtYear,
  holdingLiveValue,
  holdingPositionLabel,
  portfolioNowUsd,
  statedGoalSpeedContributions,
  makeActualKey,
  newAction,
  newHolding,
  newManualHolding,
  newOptionHolding,
  newOpeningDeposit,
  newPortfolio,
  normalizePortfolioCashModel,
  orderPortfolioGridDisplayRows,
  portfolioTotalUsdAtYear,
  sortPortfolioEquityRows,
  PORTFOLIO_TOTAL_CHART_KEY,
  resolveDepositAmount,
  sharesAtYear,
  targetCompoundStep,
  targetCompoundValue,
  growthExCash,
  cagrFrom,
  cagrExCash,
  cagrExCashFromStart,
  withResolvedDepositAmounts,
  yearEndActualUsd,
} from '../../src/lib/portfolio'
import { portfolioTotalUsdAtYear as overviewPortfolioTotalUsdAtYear } from '../../src/lib/overview'
import type {
  CashflowLine,
  PortfolioAction,
  PortfolioActualsState,
  PortfolioGrid,
  PortfolioGridRow,
  PortfolioHolding,
  SavedPortfolio,
  SavedScenario,
} from '../../src/types'

function sharedActuals(
  byMonth: Record<string, number>,
  currency: PortfolioActualsState['currency'] = 'USD',
): PortfolioActualsState {
  return { version: 1, currency, byMonth }
}

function basePortfolio(overrides: Partial<SavedPortfolio> = {}): SavedPortfolio {
  const now = new Date().toISOString()
  return {
    id: 'p1',
    name: 'Test',
    currentCash: 0,
    deposits: [newOpeningDeposit(10_000, 2026)],
    actions: [],
    holdings: [],
    createdAt: now,
    updatedAt: now,
    ...overrides,
  }
}

describe('sharesAtYear', () => {
  const holding: PortfolioHolding = {
    ...newHolding('AAPL'),
    id: 'h1',
    sharesHeld: 100,
  }

  it('starts from shares held', () => {
    expect(sharesAtYear(holding, [], 2026)).toBe(100)
  })

  it('applies buys and sells through year', () => {
    const actions: PortfolioAction[] = [
      { id: '1', type: 'buy', holdingId: 'h1', year: 2027, shares: 20 },
      { id: '2', type: 'sell', holdingId: 'h1', year: 2028, shares: 30 },
      { id: '3', type: 'buy', holdingId: 'other', year: 2027, shares: 99 },
    ]
    expect(sharesAtYear(holding, actions, 2026)).toBe(100)
    expect(sharesAtYear(holding, actions, 2027)).toBe(120)
    expect(sharesAtYear(holding, actions, 2028)).toBe(90)
  })

  it('labels a year with shares after actions, not shares held today', () => {
    const actions: PortfolioAction[] = [
      { id: '1', type: 'buy', holdingId: 'h1', year: 2028, shares: 40 },
    ]
    expect(holdingPositionLabel(holding, null)).toMatch(/100 sh/)
    expect(holdingPositionLabel(holding, null, { year: 2028, actions })).toMatch(/140 sh/)
    expect(holdingPositionLabel(holding, null, { year: 2027, actions })).toMatch(/100 sh/)
  })
})

describe('opening cash and deposits', () => {
  it('reads opening cash from isOpening deposit', () => {
    const p = basePortfolio()
    expect(getOpeningCash(p)).toBe(10_000)
  })

  it('falls back to legacy currentCash when no opening row', () => {
    const p = basePortfolio({
      currentCash: 5_000,
      deposits: [{ id: 'd1', year: 2027, amount: 1000 }],
    })
    expect(getOpeningCash(p)).toBe(5_000)
  })

  it('sums deposits through year including opening', () => {
    const p = basePortfolio({
      deposits: [
        newOpeningDeposit(10_000, 2026),
        { id: 'd2', year: 2027, amount: 2_000 },
        { id: 'd3', year: 2028, amount: 3_000 },
      ],
    })
    expect(cashFromDeposits(p, 2026)).toBe(10_000)
    expect(cashFromDeposits(p, 2027)).toBe(12_000)
    expect(cashFromDeposits(p, 2028)).toBe(15_000)
  })

  it('adds perpetual yearly amount after last explicit deposit', () => {
    const p = basePortfolio({
      deposits: [
        newOpeningDeposit(10_000, 2026),
        { id: 'd2', year: 2027, amount: 2_000 },
      ],
      perpetualYearlyDeposit: { amount: 1_000, source: 'fixed' },
    })
    // last explicit = 2027
    expect(cashFromDeposits(p, 2027)).toBe(12_000)
    expect(cashFromDeposits(p, 2028)).toBe(13_000) // +1k
    expect(cashFromDeposits(p, 2030)).toBe(15_000) // +1k × 3
  })
})

describe('statedGoalSpeedContributions', () => {
  it('skips opening and past years; current year is remaining only', () => {
    const p = basePortfolio({
      deposits: [
        newOpeningDeposit(10_000, 2026),
        { id: 'd2', year: 2026, amount: 5_000, alreadyDeposited: 2_000 },
        { id: 'd3', year: 2027, amount: 8_000 },
        { id: 'd4', year: 2025, amount: 1_000 },
      ],
    })
    expect(statedGoalSpeedContributions(p, 2026)).toEqual([
      { year: 2026, amount: 3_000 },
      { year: 2027, amount: 8_000 },
    ])
  })

  it('includes perpetual yearly after the last explicit deposit', () => {
    const p = basePortfolio({
      deposits: [
        newOpeningDeposit(10_000, 2026),
        { id: 'd2', year: 2027, amount: 2_000 },
      ],
      perpetualYearlyDeposit: { amount: 1_000, source: 'fixed' },
    })
    const rows = statedGoalSpeedContributions(p, 2026, 2029)
    expect(rows).toEqual([
      { year: 2027, amount: 2_000 },
      { year: 2028, amount: 1_000 },
      { year: 2029, amount: 1_000 },
    ])
  })

  it('fromYear is inclusive', () => {
    const p = basePortfolio({
      deposits: [
        newOpeningDeposit(10_000, 2026),
        { id: 'd2', year: 2028, amount: 5_000 },
        { id: 'd3', year: 2029, amount: 8_000 },
      ],
    })
    expect(statedGoalSpeedContributions(p, 2026, undefined, 2028)).toEqual([
      { year: 2028, amount: 5_000 },
      { year: 2029, amount: 8_000 },
    ])
  })
})

describe('portfolioNowUsd', () => {
  it('is opening cash plus live holdings and ignores future deposits', () => {
    const holding = {
      ...newManualHolding('CASHY'),
      id: 'h1',
      sharesHeld: 10,
      manualCurrentPrice: 5,
    }
    const p = basePortfolio({
      deposits: [
        newOpeningDeposit(1_000, 2026),
        { id: 'd2', year: 2027, amount: 9_999 },
      ],
      holdings: [holding],
      perpetualYearlyDeposit: { amount: 5_000, source: 'fixed' },
      actions: [{ id: 'a1', type: 'buy', holdingId: 'h1', year: 2027, shares: 100 }],
    })
    expect(portfolioNowUsd(p, [], 2026)).toBe(1_000 + 50)
  })
})

describe('perpetual growth after last projection', () => {
  it('extends grid totals with compound growth', () => {
    const p = basePortfolio({
      deposits: [newOpeningDeposit(10_000, 2026)],
      holdings: [],
      perpetualGrowthPercent: 10,
    })
    expect(getPerpetualGrowthRate(p)).toBe(10)
    // Default: inputs only
    const base = buildPortfolioGrid(p, [], 2026)
    expect(base.years).toEqual([2026])
    // Extend period to see growth
    const grid = buildPortfolioGrid(p, [], 2026, { throughYear: 2028 })
    expect(grid.years).toContain(2026)
    expect(grid.years).toContain(2028)
    const totalIdx = grid.rows.findIndex((r) => r.kind === 'total')
    const growthIdx = grid.rows.findIndex((r) => r.kind === 'growth')
    const i2026 = grid.years.indexOf(2026)
    const i2027 = grid.years.indexOf(2027)
    const i2028 = grid.years.indexOf(2028)
    expect(grid.rows[totalIdx]!.values[i2026]).toBe(10_000)
    expect(grid.rows[totalIdx]!.values[i2027]).toBeCloseTo(11_000, 6)
    expect(grid.rows[totalIdx]!.values[i2028]).toBeCloseTo(12_100, 6)
    expect(grid.rows[growthIdx]!.values[i2027]).toBeCloseTo(11_000, 6)
    // Equity/cash empty on growth years
    const cashIdx = grid.rows.findIndex((r) => r.kind === 'cash')
    expect(grid.rows[cashIdx]!.values[i2027]).toBe(0)
  })

  it('stacks perpetual yearly deposit with growth rate', () => {
    const p = basePortfolio({
      deposits: [newOpeningDeposit(10_000, 2026)],
      holdings: [],
      perpetualGrowthPercent: 10,
      perpetualYearlyDeposit: { amount: 1_000, source: 'fixed' },
    })
    // 2027: 10000 * 1.1 + 1000 = 12000
    // 2028: 12000 * 1.1 + 1000 = 14200
    expect(compoundWithGrowthAndDeposits(10_000, 2026, 2027, 10, p)).toBeCloseTo(12_000, 6)
    expect(compoundWithGrowthAndDeposits(10_000, 2026, 2028, 10, p)).toBeCloseTo(14_200, 6)

    const grid = buildPortfolioGrid(p, [], 2026, { throughYear: 2028 })
    const totalIdx = grid.rows.findIndex((r) => r.kind === 'total')
    const i2027 = grid.years.indexOf(2027)
    const i2028 = grid.years.indexOf(2028)
    expect(grid.rows[totalIdx]!.values[i2027]).toBeCloseTo(12_000, 6)
    expect(grid.rows[totalIdx]!.values[i2028]).toBeCloseTo(14_200, 6)
  })
})

describe('scenario projection share prices on portfolio', () => {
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
      sharesOutstanding: null, // often missing from quotes — must derive
      instrumentType: null,
      mcapOverride: null,
      easyRows: [
        {
          id: 'e1',
          year: 2027,
          projectedMarketCap: 2_000_000,
        },
        {
          id: 'e2',
          year: 2030,
          projectedMarketCap: 4_000_000,
        },
      ],
      advancedRows: [],
      createdAt: now,
      updatedAt: now,
      ...overrides,
    }
  }

  it('derives shares from mcap/price so projection years get prices', () => {
    const sc = scenario()
    const prices = getScenarioSharePriceByYear(sc, 'easy', 2026)
    // shares = 1e6 / 10 = 100_000
    expect(prices.get(2027)).toBeCloseTo(20, 6) // 2e6 / 1e5
    expect(prices.get(2030)).toBeCloseTo(40, 6)
  })

  it('uses current-year projection for year-end but not for Now (live)', () => {
    const sc = scenario({
      currentPrice: 10,
      currentMarketCap: 1_000_000,
      easyRows: [
        { id: 'e0', year: 2026, projectedMarketCap: 1_500_000 }, // year-end
        { id: 'e1', year: 2027, projectedMarketCap: 2_000_000 },
      ],
    })
    // year-end 2026 price = 1.5e6 / 1e5 = 15
    const prices = getScenarioSharePriceByYear(sc, 'easy', 2026)
    expect(prices.get(2026)).toBeCloseTo(15, 6)

    const holding: PortfolioHolding = {
      ...newHolding('AAA'),
      id: 'h1',
      sharesHeld: 100,
      scenarioId: sc.id,
      basis: 'easy',
      manualCurrentPrice: null,
    }
    // Year-end 2026 uses projection; Now uses live $10
    const values = computeHoldingValues(holding, sc, [], 2026)
    expect(values.get(2026)).toBeCloseTo(1_500, 6) // 100 × $15
    expect(holdingLiveValue(holding, sc, [], 2026)).toBeCloseTo(1_000, 6) // 100 × $10

    const grid = buildPortfolioGrid(
      basePortfolio({
        deposits: [newOpeningDeposit(0, 2026)],
        holdings: [holding],
      }),
      [sc],
      2026,
    )
    const eq = grid.rows.find((r) => r.kind === 'equity')!
    expect(eq.values[grid.years.indexOf(2026)]).toBeCloseTo(1_500, 6)

    const chart = buildPortfolioChartData(grid, basePortfolio({
      deposits: [newOpeningDeposit(0, 2026)],
      holdings: [holding],
    }), [sc], 2026)
    const now = chart.find((p) => p.isNow)!
    const y2026 = chart.find((p) => p.year === 2026)!
    expect(now.total).toBeCloseTo(1_000, 6)
    expect(y2026.total).toBeCloseTo(1_500, 6)
  })

  it('shows holding values for 2027 and 2030 on the grid', () => {
    const sc = scenario()
    const holding: PortfolioHolding = {
      ...newHolding('AAA'),
      id: 'h1',
      sharesHeld: 100,
      scenarioId: sc.id,
      basis: 'easy',
      manualCurrentPrice: null,
    }
    const p = basePortfolio({
      deposits: [newOpeningDeposit(0, 2026)],
      holdings: [holding],
    })
    const values = computeHoldingValues(holding, sc, [], 2026)
    expect(values.get(2027)).toBeCloseTo(2_000, 6) // 100 * $20
    expect(values.get(2030)).toBeCloseTo(4_000, 6)

    const grid = buildPortfolioGrid(p, [sc], 2026)
    expect(grid.years).toContain(2027)
    expect(grid.years).toContain(2030)
    const eq = grid.rows.find((r) => r.kind === 'equity')!
    const i2027 = grid.years.indexOf(2027)
    const i2030 = grid.years.indexOf(2030)
    expect(eq.values[i2027]).toBeCloseTo(2_000, 6)
    expect(eq.values[i2030]).toBeCloseTo(4_000, 6)
  })

  it('stores 0 after a full sell so later years do not reuse the last mark', () => {
    const sc = scenario()
    const holding: PortfolioHolding = {
      ...newHolding('AAA'),
      id: 'h1',
      sharesHeld: 100,
      scenarioId: sc.id,
      basis: 'easy',
      manualCurrentPrice: null,
    }
    const actions: PortfolioAction[] = [
      { id: 's1', type: 'sell', holdingId: 'h1', year: 2028, shares: 100 },
    ]
    expect(sharesAtYear(holding, actions, 2027)).toBe(100)
    expect(sharesAtYear(holding, actions, 2028)).toBe(0)
    expect(computeHoldingValues(holding, sc, actions, 2026).get(2028)).toBe(0)
    expect(holdingValueAtYear(holding, sc, actions, 2029, 2026)).toBe(0)
    expect(holdingValueAtYear(holding, sc, actions, 2030, 2026)).toBe(0)
  })

  it('shows value again after a later buy', () => {
    const sc = scenario()
    const holding: PortfolioHolding = {
      ...newHolding('AAA'),
      id: 'h1',
      sharesHeld: 100,
      scenarioId: sc.id,
      basis: 'easy',
      manualCurrentPrice: null,
    }
    const actions: PortfolioAction[] = [
      { id: 's1', type: 'sell', holdingId: 'h1', year: 2028, shares: 100 },
      { id: 'b1', type: 'buy', holdingId: 'h1', year: 2030, shares: 50 },
    ]
    expect(holdingValueAtYear(holding, sc, actions, 2029, 2026)).toBe(0)
    expect(holdingValueAtYear(holding, sc, actions, 2030, 2026)).toBeCloseTo(2_000, 6)
  })

  it('uses advanced projections when holding basis is easy but only advanced is filled', () => {
    const sc = scenario({
      easyRows: [{ id: 'e0', year: 2030, projectedMarketCap: null }],
      advancedRows: [
        {
          id: 'a1',
          year: 2027,
          dilutionFactor: 1,
          revenue: 100_000,
          psMultiple: 20, // mcap 2e6
          fcf: null,
          pfcfMultiple: null,
          profit: null,
          peMultiple: null,
        },
        {
          id: 'a2',
          year: 2030,
          dilutionFactor: 1,
          revenue: 200_000,
          psMultiple: 20, // mcap 4e6
          fcf: null,
          pfcfMultiple: null,
          profit: null,
          peMultiple: null,
        },
      ],
    })
    const holding: PortfolioHolding = {
      ...newHolding('AAA'),
      id: 'h1',
      sharesHeld: 100,
      scenarioId: sc.id,
      basis: 'easy', // default — must fall back to ps
      manualCurrentPrice: null,
    }
    const values = computeHoldingValues(holding, sc, [], 2026)
    expect(values.get(2027)).toBeCloseTo(2_000, 6)
    expect(values.get(2030)).toBeCloseTo(4_000, 6)

    const grid = buildPortfolioGrid(
      basePortfolio({
        deposits: [newOpeningDeposit(0, 2026)],
        holdings: [holding],
      }),
      [sc],
      2026,
    )
    const eq = grid.rows.find((r) => r.kind === 'equity')!
    expect(eq.values[grid.years.indexOf(2027)]).toBeCloseTo(2_000, 6)
    expect(eq.values[grid.years.indexOf(2030)]).toBeCloseTo(4_000, 6)
  })

  it('values easy projections with only price+mcap (no shares outstanding)', () => {
    const sc = scenario({
      sharesOutstanding: null,
      currentPrice: 50,
      currentMarketCap: 5_000_000,
      easyRows: [{ id: 'e1', year: 2028, projectedMarketCap: 10_000_000 }],
    })
    // px = 50 * (10e6 / 5e6) = 100; 10 shares → 1000
    const holding: PortfolioHolding = {
      ...newHolding('AAA'),
      id: 'h1',
      sharesHeld: 10,
      scenarioId: sc.id,
      basis: 'easy',
    }
    const values = computeHoldingValues(holding, sc, [], 2026)
    expect(values.get(2028)).toBeCloseTo(1_000, 6)
  })

  it('carries last known equity value across intermediate stated years', () => {
    const sc = scenario({
      easyRows: [{ id: 'e1', year: 2030, projectedMarketCap: 2_000_000 }],
    })
    const holding: PortfolioHolding = {
      ...newHolding('AAA'),
      id: 'h1',
      sharesHeld: 100,
      scenarioId: sc.id,
      basis: 'easy',
      manualCurrentPrice: 10,
    }
    const p = basePortfolio({
      deposits: [
        newOpeningDeposit(0, 2026),
        { id: 'd2', year: 2028, amount: 100 }, // creates intermediate year column
      ],
      holdings: [holding],
    })
    const grid = buildPortfolioGrid(p, [sc], 2026)
    const eq = grid.rows.find((r) => r.kind === 'equity')!
    // 2026 live: 100 * 10 = 1000, carried to 2028; 2030 jumps to 2000
    expect(eq.values[grid.years.indexOf(2026)]).toBeCloseTo(1_000, 6)
    expect(eq.values[grid.years.indexOf(2028)]).toBeCloseTo(1_000, 6)
    expect(eq.values[grid.years.indexOf(2030)]).toBeCloseTo(2_000, 6)
    // holdingValueAtYear matches for intermediate year not in sparse map
    expect(holdingValueAtYear(holding, sc, [], 2028, 2026)).toBeCloseTo(1_000, 6)
  })

  it('grows unprojected stocks at the portfolio terminal rate', () => {
    const long = scenario({
      id: 'long',
      symbol: 'LONG',
      easyRows: [{ id: 'e1', year: 2030, projectedMarketCap: 2_000_000 }],
    })
    const short = scenario({
      id: 'short',
      symbol: 'SHORT',
      easyRows: [],
      currentPrice: 10,
      currentMarketCap: 1_000_000,
      sharesOutstanding: 100_000,
    })
    const hLong: PortfolioHolding = {
      ...newHolding('LONG'),
      id: 'hl',
      sharesHeld: 100,
      scenarioId: long.id,
      basis: 'easy',
      manualCurrentPrice: 10,
    }
    const hShort: PortfolioHolding = {
      ...newHolding('SHORT'),
      id: 'hs',
      sharesHeld: 50,
      scenarioId: short.id,
      basis: 'easy',
      manualCurrentPrice: 10,
    }
    const p = basePortfolio({
      deposits: [
        newOpeningDeposit(0, 2026),
        { id: 'd2', year: 2028, amount: 0 },
      ],
      holdings: [hLong, hShort],
      perpetualGrowthPercent: 10,
    })
    const grid = buildPortfolioGrid(p, [long, short], 2026)
    const shortRow = grid.rows.find((r) => r.holdingId === 'hs')!
    // 2026 live 50×10 = 500. 2028: nobody has a projection → flat carry.
    expect(shortRow.values[grid.years.indexOf(2026)]).toBeCloseTo(500, 6)
    expect(shortRow.values[grid.years.indexOf(2028)]).toBeCloseTo(500, 6)
    // 2030: LONG has a projection, SHORT does not → SHORT grows at 10%
    expect(shortRow.values[grid.years.indexOf(2030)]).toBeCloseTo(500 * 1.1 ** 4, 6)
    const longRow = grid.rows.find((r) => r.holdingId === 'hl')!
    expect(longRow.values[grid.years.indexOf(2030)]).toBeCloseTo(2_000, 6)
  })
})

describe('portfolio vs overview totals match', () => {
  it('grid totals equal portfolioTotalUsdAtYear and overview for every year', () => {
    const now = new Date().toISOString()
    const sc: SavedScenario = {
      id: 'sc1',
      symbol: 'AAA',
      name: 'Base',
      companyName: null,
      currency: 'USD',
      currentPrice: 10,
      currentMarketCap: 1_000_000,
      sharesOutstanding: 100_000,
      instrumentType: null,
      mcapOverride: null,
      easyRows: [
        { id: 'e1', year: 2027, projectedMarketCap: 2_000_000 },
        { id: 'e2', year: 2030, projectedMarketCap: 4_000_000 },
      ],
      advancedRows: [],
      createdAt: now,
      updatedAt: now,
    }
    const holding: PortfolioHolding = {
      ...newHolding('AAA'),
      id: 'h1',
      sharesHeld: 100,
      scenarioId: sc.id,
      basis: 'easy',
    }
    const p = basePortfolio({
      deposits: [
        newOpeningDeposit(5_000, 2026),
        { id: 'd2', year: 2028, amount: 500 },
      ],
      holdings: [holding],
      perpetualGrowthPercent: 8,
      perpetualYearlyDeposit: { amount: 200, source: 'fixed' },
    })
    const grid = buildPortfolioGrid(p, [sc], 2026, { throughYear: 2032 })
    for (let i = 0; i < grid.years.length; i++) {
      const y = grid.years[i]!
      const fromFn = portfolioTotalUsdAtYear(p, [sc], y, 2026)
      const fromOverview = overviewPortfolioTotalUsdAtYear(p, [sc], y, null, 2026)
      expect(grid.totals[i], `grid ${y}`).toBeCloseTo(fromFn, 6)
      expect(fromOverview, `overview ${y}`).toBeCloseTo(fromFn, 6)
    }
    // Intermediate year 2029 has no stock projection → flat carry from 2027
    const t2029 = portfolioTotalUsdAtYear(p, [sc], 2029, 2026)
    const cash2029 = cashAtYear(p, 2029, [sc], 2026)
    expect(t2029).toBeCloseTo(cash2029 + 2_000, 6)
  })
})

describe('CHF fixed deposits do not bake FX into stored amount', () => {
  it('resolveDepositAmount converts CHF→USD only at resolve time', () => {
    const d = {
      id: 'd1',
      year: 2026,
      amount: 900,
      currency: 'CHF' as const,
      isOpening: true,
    }
    expect(resolveDepositAmount(d, { incomeCostLines: [], usdToChf: 0.9 })).toBeCloseTo(1000)
    expect(resolveDepositAmount(d, { incomeCostLines: [], usdToChf: 0.8 })).toBeCloseTo(1125)
    // Stored amount unchanged
    expect(d.amount).toBe(900)
  })

  it('withResolvedDepositAmounts uses FX for CHF cash math', () => {
    const p = basePortfolio({
      deposits: [newOpeningDeposit(900, 2026)].map((d) => ({
        ...d,
        currency: 'CHF' as const,
      })),
    })
    const resolved = withResolvedDepositAmounts(p, {
      incomeCostLines: [],
      usdToChf: 0.9,
    })
    expect(getOpeningCash(resolved)).toBeCloseTo(1000)
    // Source portfolio still CHF nominal
    expect(getOpeningCash(p)).toBe(900)
  })
})

describe('manual / option positions', () => {
  it('values manual holdings with qty × mark and year overrides', () => {
    const h = {
      ...newManualHolding('AAPL 180C'),
      sharesHeld: 10,
      manualCurrentPrice: 5.5,
      yearOverrides: [{ year: 2027, valueDollars: 0 }],
    }
    expect(holdingLiveValue(h, null, [], 2026)).toBeCloseTo(55, 6)
    const map = computeHoldingValues(h, null, [], 2026)
    expect(map.get(2026)).toBeCloseTo(55, 6)
    expect(map.get(2027)).toBe(0)
  })

  it('absolute override wins without requiring shares', () => {
    const h = {
      ...newManualHolding('Custom'),
      sharesHeld: 0,
      yearOverrides: [{ year: 2026, valueDollars: 12_000 }],
    }
    expect(holdingLiveValue(h, null, [], 2026)).toBe(12_000)
  })

  it('allows negative qty, unit mark, and absolute overrides', () => {
    const short = {
      ...newManualHolding('SHORT'),
      sharesHeld: -10,
      manualCurrentPrice: 4,
    }
    expect(holdingLiveValue(short, null, [], 2026)).toBeCloseTo(-40, 6)

    const negMark = {
      ...newManualHolding('LIAB'),
      sharesHeld: 2,
      manualCurrentPrice: -50,
    }
    expect(holdingLiveValue(negMark, null, [], 2026)).toBeCloseTo(-100, 6)

    const absNeg = {
      ...newManualHolding('LOAN'),
      sharesHeld: 0,
      yearOverrides: [{ year: 2026, valueDollars: -25_000 }],
    }
    expect(holdingLiveValue(absNeg, null, [], 2026)).toBe(-25_000)

    const zeroMark = {
      ...newManualHolding('EXP'),
      sharesHeld: 3,
      manualCurrentPrice: 0,
    }
    expect(holdingLiveValue(zeroMark, null, [], 2026)).toBe(0)
  })

  it('builds grid and chart data without throwing for manual positions', () => {
    const h1 = {
      ...newManualHolding('OPT1'),
      sharesHeld: 5,
      manualCurrentPrice: 2,
      yearOverrides: [
        { year: 2027, valueDollars: 0 },
        { year: 2028, valueDollars: 100 },
      ],
    }
    const h2 = {
      ...newManualHolding('OPT2'),
      sharesHeld: 0,
      yearOverrides: [{ year: 2026, valueDollars: 50_000 }],
    }
    const p = basePortfolio({
      deposits: [newOpeningDeposit(1_000, 2026)],
      holdings: [h1, h2],
    })
    const grid = buildPortfolioGrid(p, [], 2026, { throughYear: 2028 })
    expect(grid.years.length).toBeGreaterThan(0)
    expect(grid.rows.some((r) => r.kind === 'equity')).toBe(true)
    const data = buildPortfolioChartData(grid, p, [], 2026, {
      mode: 'stacked',
      fromYear: 2026,
      toYear: 2028,
    })
    expect(data.some((d) => d.isNow)).toBe(true)
    expect(data.every((d) => Number.isFinite(d.total))).toBe(true)
    // every equity key present on now bar as a number
    for (const row of grid.rows.filter((r) => r.kind === 'equity')) {
      expect(typeof data.find((d) => d.isNow)![row.key]).toBe('number')
    }
    const totalMode = buildPortfolioChartData(grid, p, [], 2026, {
      mode: 'total',
      fromYear: 2026,
      toYear: 2028,
    })
    expect(totalMode.some((d) => d.isNow)).toBe(true)
  })
})

describe('portfolio actuals and chart', () => {
  it('yearEndActualUsd uses last month with a value', () => {
    const actuals = sharedActuals({
      [makeActualKey(2024, 3)]: 100,
      [makeActualKey(2024, 11)]: 200,
      [makeActualKey(2024, 6)]: 150,
    })
    expect(yearEndActualUsd(actuals, 2024, null)).toBe(200)
    expect(yearEndActualUsd(actuals, 2023, null)).toBeNull()
  })

  it('chart includes Now between past actuals and current year', () => {
    const p = basePortfolio({
      deposits: [newOpeningDeposit(1_000, 2026)],
    })
    const actuals = sharedActuals({
      [makeActualKey(2024, 12)]: 50_000,
      [makeActualKey(2025, 6)]: 55_000,
    })
    const grid = buildPortfolioGrid(p, [], 2026, { throughYear: 2027 })
    const data = buildPortfolioChartData(grid, p, [], 2026, {
      mode: 'total',
      fromYear: 2024,
      toYear: 2027,
      actuals,
    })
    const years = data.map((d) => (d.isNow ? 'now' : String(d.year)))
    expect(years).toEqual(['2024', '2025', 'now', '2026', '2027'])
    const now = data.find((d) => d.isNow)
    expect(now?.total).toBe(1_000)
    const y2024 = data.find((d) => d.year === 2024)
    expect(y2024?.isActual).toBe(true)
    expect(y2024?.total).toBe(50_000)
    expect(y2024?.[PORTFOLIO_TOTAL_CHART_KEY]).toBe(50_000)
    const y2025 = data.find((d) => d.year === 2025)
    expect(y2025?.total).toBe(55_000)
  })

  it('two portfolios share the same past actual bar', () => {
    const actuals = sharedActuals({ [makeActualKey(2024, 12)]: 80_000 })
    const a = basePortfolio({ id: 'a', deposits: [newOpeningDeposit(1, 2026)] })
    const b = basePortfolio({ id: 'b', deposits: [newOpeningDeposit(2, 2026)] })
    const opts = { mode: 'total' as const, fromYear: 2024, toYear: 2026, actuals }
    const da = buildPortfolioChartData(buildPortfolioGrid(a, [], 2026), a, [], 2026, opts)
    const db = buildPortfolioChartData(buildPortfolioGrid(b, [], 2026), b, [], 2026, opts)
    expect(da.find((d) => d.year === 2024)?.total).toBe(80_000)
    expect(db.find((d) => d.year === 2024)?.total).toBe(80_000)
  })

  it('Now bar uses sharesHeld only — ignores buy/sell actions', () => {
    const h = {
      ...newHolding('AAA'),
      id: 'h1',
      sharesHeld: 10,
      scenarioId: 'sc1',
    }
    const sc: SavedScenario = {
      id: 'sc1',
      symbol: 'AAA',
      name: 'S',
      companyName: null,
      currency: 'USD',
      currentPrice: 20,
      currentMarketCap: 20,
      sharesOutstanding: 1,
      instrumentType: null,
      mcapOverride: null,
      easyRows: [],
      advancedRows: [],
      createdAt: '2026-01-01T00:00:00.000Z',
      updatedAt: '2026-01-01T00:00:00.000Z',
    }
    const p = basePortfolio({
      deposits: [newOpeningDeposit(0, 2026)],
      holdings: [h],
      actions: [
        {
          id: 'a1',
          type: 'buy',
          holdingId: 'h1',
          year: 2026,
          shares: 100,
        },
      ],
    })
    const grid = buildPortfolioGrid(p, [sc], 2026, { throughYear: 2026 })
    const data = buildPortfolioChartData(grid, p, [sc], 2026, {
      mode: 'stacked',
      fromYear: 2026,
      toYear: 2026,
    })
    const now = data.find((d) => d.isNow)
    // 10 shares × $20 = $200 (not 110 shares)
    expect(now?.total).toBeCloseTo(200, 6)
    const eq = now?.breakdown?.find((b) => b.key.startsWith('eq-') || b.ticker)
    expect(eq?.shares).toBe(10)
    const y2026 = data.find((d) => d.year === 2026 && !d.isNow)
    const yEq = y2026?.breakdown?.find((b) => b.key === 'h1')
    expect(yEq?.shares).toBe(110)
  })
})

describe('applyPortfolioValuesToTarget', () => {
  it('cash-only leaves holdings unchanged', () => {
    const srcHold = { ...newHolding('AAA'), id: 's1', sharesHeld: 42 }
    const tgtHold = { ...newHolding('AAA'), id: 't1', sharesHeld: 1 }
    const source = basePortfolio({
      deposits: [{ ...newOpeningDeposit(5_000, 2026), currency: 'CHF' }],
      holdings: [srcHold],
      perpetualYearlyDeposit: { amount: 100, currency: 'CHF', source: 'fixed' },
    })
    const target = basePortfolio({
      id: 'p2',
      name: 'Other',
      deposits: [newOpeningDeposit(10, 2026)],
      holdings: [tgtHold],
    })
    const next = applyPortfolioValuesToTarget(source, target, { cash: true })
    expect(getOpeningCash(next)).toBe(5_000)
    expect(next.deposits.find((d) => d.isOpening)?.currency).toBe('CHF')
    expect(next.holdings.find((h) => h.symbol === 'AAA')?.sharesHeld).toBe(1)
    expect(next.perpetualYearlyDeposit?.amount).toBe(100)
    expect(next.id).toBe('p2')
  })

  it('holdings-only copies shares; optional actions remapped by symbol', () => {
    const srcHold = { ...newHolding('AAA'), id: 's1', sharesHeld: 42 }
    const tgtHold = { ...newHolding('AAA'), id: 't1', sharesHeld: 1 }
    const otherHold = { ...newHolding('BBB'), id: 't2', sharesHeld: 9 }
    const source = basePortfolio({
      deposits: [newOpeningDeposit(1, 2026)],
      holdings: [srcHold],
      actions: [
        {
          id: 'a1',
          type: 'buy',
          holdingId: 's1',
          year: 2028,
          shares: 5,
          price: 12,
        },
      ],
    })
    const target = basePortfolio({
      id: 'p2',
      name: 'Other',
      deposits: [newOpeningDeposit(99, 2026)],
      holdings: [tgtHold, otherHold],
      actions: [
        {
          id: 'old',
          type: 'sell',
          holdingId: 't1',
          year: 2027,
          shares: 1,
        },
        {
          id: 'keep',
          type: 'buy',
          holdingId: 't2',
          year: 2029,
          shares: 2,
        },
      ],
    })
    const stocksOnly = applyPortfolioValuesToTarget(source, target, {
      holdings: true,
    })
    expect(getOpeningCash(stocksOnly)).toBe(99)
    expect(stocksOnly.holdings.find((h) => h.symbol === 'AAA')?.sharesHeld).toBe(42)
    expect(stocksOnly.holdings.find((h) => h.symbol === 'BBB')?.sharesHeld).toBe(9)
    // actions unchanged when not requested
    expect(stocksOnly.actions).toHaveLength(2)

    const withActions = applyPortfolioValuesToTarget(source, target, {
      holdings: true,
      actions: true,
    })
    expect(withActions.holdings.find((h) => h.symbol === 'AAA')?.sharesHeld).toBe(42)
    // BBB action kept; AAA old sell replaced by source buy remapped to t1
    expect(withActions.actions.some((a) => a.holdingId === 't2' && a.shares === 2)).toBe(true)
    const aaaActs = withActions.actions.filter((a) => a.holdingId === 't1')
    expect(aaaActs).toHaveLength(1)
    expect(aaaActs[0]!.type).toBe('buy')
    expect(aaaActs[0]!.shares).toBe(5)
    expect(aaaActs[0]!.price).toBe(12)
    expect(aaaActs[0]!.id).not.toBe('a1')
  })

  it('appends source-only option positions onto the target', () => {
    const opt = newOptionHolding(
      {
        underlying: 'AAPL',
        expiration: '2026-08-21',
        right: 'C',
        strike: 150,
        multiplier: 100,
        occSymbol: 'AAPL260821C00150000',
      },
      4.2,
      -2,
    )
    const source = basePortfolio({
      deposits: [newOpeningDeposit(1, 2026)],
      holdings: [{ ...newHolding('AAA'), id: 's1', sharesHeld: 3 }, opt],
    })
    const target = basePortfolio({
      id: 'p2',
      name: 'Other',
      deposits: [newOpeningDeposit(1, 2026)],
      holdings: [{ ...newHolding('AAA'), id: 't1', sharesHeld: 1 }],
    })
    const next = applyPortfolioValuesToTarget(source, target, { holdings: true })
    expect(next.holdings.find((h) => h.symbol === 'AAA')?.sharesHeld).toBe(3)
    const copied = next.holdings.find((h) => h.option?.occSymbol === 'AAPL260821C00150000')
    expect(copied).toBeTruthy()
    expect(copied!.id).not.toBe(opt.id)
    expect(copied!.sharesHeld).toBe(-2)
    expect(copied!.manualCurrentPrice).toBeCloseTo(4.2)
    expect(copied!.manualOnly).toBe(true)
  })

})

describe('already deposited', () => {
  it('current-year contribution is planned minus already; past years full', () => {
    const d = {
      id: 'd1',
      year: 2026,
      amount: 20_000,
      alreadyDeposited: 8_000,
    }
    expect(depositContributionTowardCash(d, 2026, 2026)).toBe(12_000)
    expect(depositContributionTowardCash(d, 2027, 2026)).toBe(12_000)
    expect(depositContributionTowardCash(d, 2027, 2027)).toBe(0)
    expect(depositContributionTowardCash({ ...d, year: 2025 }, 2026, 2027)).toBe(20_000)
    expect(depositContributionTowardCash({ ...d, year: 2025 }, 2026, 2026)).toBe(0)
  })

  it('cashFromDeposits does not double-count already deposited into opening', () => {
    const p = basePortfolio({
      deposits: [
        { ...newOpeningDeposit(50_000, 2026), isOpening: true },
        {
          id: 'plan',
          year: 2026,
          amount: 20_000,
          alreadyDeposited: 8_000, // already inside the 50k opening
        },
      ],
      currentCash: 0,
    })
    // Opening 50k + remaining 12k = 62k (not 70k)
    expect(cashFromDeposits(p, 2026, 2026)).toBe(62_000)
    expect(cashAtYear(p, 2026, [], 2026)).toBe(62_000)
  })

  it('current calendar year 2027: Budget inflow not added twice when opening already includes it', () => {
    const currentYear = 2027
    const budgetInflowUsd = 20_000
    const p = basePortfolio({
      deposits: [
        newOpeningDeposit(50_000 + budgetInflowUsd, currentYear),
        {
          id: 'budget-2027',
          year: currentYear,
          amount: budgetInflowUsd,
          source: 'fixed',
          alreadyDeposited: budgetInflowUsd,
        },
      ],
    })
    expect(portfolioNowUsd(p, [], currentYear)).toBe(70_000)
    expect(cashFromDeposits(p, currentYear, currentYear)).toBe(70_000)
    expect(cashAtYear(p, currentYear, [], currentYear)).toBe(70_000)
  })

  it('flags duplicate surplus deposits for the same year and Budget scenario', () => {
    const p = basePortfolio({
      deposits: [
        newOpeningDeposit(10_000, 2027),
        {
          id: 'a',
          year: 2027,
          amount: 0,
          source: 'surplus',
          surplusScenarioId: 'budget-1',
          surplusPercent: 50,
        },
        {
          id: 'b',
          year: 2027,
          amount: 0,
          source: 'surplus',
          surplusScenarioId: 'budget-1',
          surplusPercent: 100,
        },
      ],
    })
    expect(duplicateSurplusDepositKeys(p)).toEqual([
      { year: 2027, surplusScenarioId: 'budget-1' },
    ])
  })

  it('prior-year deposit rows do not inflate current-year column after year rollover', () => {
    const currentYear = 2027
    const p = basePortfolio({
      deposits: [
        newOpeningDeposit(62_000, currentYear),
        {
          id: 'plan-2026',
          year: 2026,
          amount: 20_000,
          alreadyDeposited: 8_000,
        },
        {
          id: 'budget-2027',
          year: currentYear,
          amount: 15_000,
          source: 'fixed',
        },
      ],
    })
    // Opening reflects end-of-2026 cash; only 2027 plan should add on the 2027 column.
    expect(cashFromDeposits(p, currentYear, currentYear)).toBe(62_000 + 15_000)
    expect(portfolioNowUsd(p, [], currentYear)).toBe(62_000)
  })
})

describe('normalizePortfolioCashModel', () => {
  it('creates opening deposit from currentCash and zeros currentCash', () => {
    const p = basePortfolio({
      currentCash: 7_500,
      deposits: [],
    })
    const n = normalizePortfolioCashModel(p)
    expect(n.currentCash).toBe(0)
    expect(n.deposits.some((d) => d.isOpening)).toBe(true)
    expect(getOpeningCash(n)).toBe(7_500)
  })

  it('ensures exactly one opening flag', () => {
    const p = basePortfolio({
      deposits: [
        { id: 'a', year: 2026, amount: 1, isOpening: true },
        { id: 'b', year: 2026, amount: 2, isOpening: true },
      ],
    })
    const n = normalizePortfolioCashModel(p)
    expect(n.deposits.filter((d) => d.isOpening)).toHaveLength(1)
  })
})

describe('cashAtYear with actions', () => {
  it('reduces cash on buy using trade price', () => {
    const holding: PortfolioHolding = {
      ...newHolding('AAA'),
      id: 'h1',
      sharesHeld: 10,
      scenarioId: 'sc1',
    }
    const sc: SavedScenario = {
      id: 'sc1',
      symbol: 'AAA',
      name: 'S',
      companyName: null,
      currency: 'USD',
      currentPrice: 50,
      currentMarketCap: 50,
      sharesOutstanding: 1,
      instrumentType: null,
      mcapOverride: null,
      easyRows: [],
      advancedRows: [],
      createdAt: '2026-01-01T00:00:00.000Z',
      updatedAt: '2026-01-01T00:00:00.000Z',
    }
    const p = basePortfolio({
      holdings: [holding],
      deposits: [newOpeningDeposit(1_000, 2026)],
      actions: [newAction('buy', 'h1', 2026)].map((a) => ({ ...a, shares: 2 })),
    })
    // buy 2 * $50 = $100
    expect(cashAtYear(p, 2026, [sc], 2026)).toBe(900)
  })

  it('uses explicit action price over live/scenario price', () => {
    const holding: PortfolioHolding = {
      ...newHolding('AAA'),
      id: 'h1',
      sharesHeld: 10,
      manualCurrentPrice: 50,
    }
    const p = basePortfolio({
      holdings: [holding],
      deposits: [newOpeningDeposit(1_000, 2026)],
      actions: [
        {
          ...newAction('buy', 'h1', 2027),
          shares: 2,
          price: 25, // override — not 50
        },
      ],
    })
    // buy 2 * $25 = $50; opening still 1000
    expect(cashAtYear(p, 2027, [], 2026)).toBe(950)
  })
})

describe('clonePortfolio', () => {
  it('deep-clones with new ids and remapped actions', () => {
    const holding = { ...newHolding('MSFT'), id: 'hold-old', sharesHeld: 5 }
    const source = basePortfolio({
      name: 'Original',
      holdings: [holding],
      actions: [{ id: 'act-old', type: 'buy', holdingId: 'hold-old', year: 2028, shares: 1 }],
    })
    const copy = clonePortfolio(source, 'Copy name')
    expect(copy.id).not.toBe(source.id)
    expect(copy.name).toBe('Copy name')
    expect(copy.holdings[0].id).not.toBe('hold-old')
    expect(copy.holdings[0].symbol).toBe('MSFT')
    expect(copy.actions[0].holdingId).toBe(copy.holdings[0].id)
    expect(copy.actions[0].id).not.toBe('act-old')
  })

  it('is independent from source after clone', () => {
    const source = newPortfolio('A')
    const copy = clonePortfolio(source, 'B')
    copy.deposits[0].amount = 99
    expect(source.deposits[0].amount).not.toBe(99)
  })

  it('copies surplus deposit fields', () => {
    const source = basePortfolio({
      deposits: [
        newOpeningDeposit(0, 2026),
        {
          id: 'd1',
          year: 2027,
          amount: 0,
          source: 'surplus',
          surplusScenarioId: 'sc-1',
          surplusPercent: 40,
        },
      ],
    })
    const copy = clonePortfolio(source, 'Copy')
    const surplus = copy.deposits.find((d) => d.source === 'surplus')
    expect(surplus).toBeTruthy()
    expect(surplus!.surplusScenarioId).toBe('sc-1')
    expect(surplus!.surplusPercent).toBe(40)
  })

  it('copies goal-speed inputs with new extra ids', () => {
    const source = basePortfolio({
      goalSpeed: {
        goalAmount: 500_000,
        currency: 'CHF',
        ratePercent: 8,
        customStart: 120_000,
        extras: [{ id: 'ex-old', year: 2027, amount: 10_000 }],
      },
    })
    const copy = clonePortfolio(source, 'Copy')
    expect(copy.goalSpeed?.goalAmount).toBe(500_000)
    expect(copy.goalSpeed?.currency).toBe('CHF')
    expect(copy.goalSpeed?.extras[0]?.year).toBe(2027)
    expect(copy.goalSpeed?.extras[0]?.id).not.toBe('ex-old')
  })

  it('does not copy embedded actuals (shared store owns them)', () => {
    const source = basePortfolio({
      actuals: { '2024-12': 100_000 },
      actualsCurrency: 'CHF',
    })
    const copy = clonePortfolio(source, 'Copy')
    expect(copy.actuals).toBeUndefined()
    expect(copy.actualsCurrency).toBeUndefined()
  })
})

describe('surplus-linked deposits', () => {
  const lines: CashflowLine[] = [
    {
      id: 'i1',
      scenarioId: 'sc-1',
      kind: 'income',
      name: 'Salary',
      cadence: 'recurring',
      yearlyAmount: 120_000,
    },
    {
      id: 'c1',
      scenarioId: 'sc-1',
      kind: 'cost',
      name: 'Rent',
      cadence: 'recurring',
      yearlyAmount: 40_000,
    },
  ]

  it('resolveDepositAmount uses % of positive surplus (CHF→USD)', () => {
    // surplus 80_000 CHF, 25% = 20_000 CHF; rate 0.8 CHF/USD → 25_000 USD
    const amount = resolveDepositAmount(
      {
        id: 'd',
        year: 2027,
        amount: 0,
        source: 'surplus',
        surplusScenarioId: 'sc-1',
        surplusPercent: 25,
      },
      { incomeCostLines: lines, usdToChf: 0.8 },
    )
    expect(amount).toBeCloseTo(20_000 / 0.8, 6)
  })

  it('surplus ignores negative net (no deposit)', () => {
    const deficitLines: CashflowLine[] = [
      {
        id: 'i1',
        scenarioId: 'sc-1',
        kind: 'income',
        name: 'Job',
        cadence: 'recurring',
        yearlyAmount: 10_000,
      },
      {
        id: 'c1',
        scenarioId: 'sc-1',
        kind: 'cost',
        name: 'Life',
        cadence: 'recurring',
        yearlyAmount: 50_000,
      },
    ]
    const amount = resolveDepositAmount(
      {
        id: 'd',
        year: 2027,
        amount: 999,
        source: 'surplus',
        surplusScenarioId: 'sc-1',
        surplusPercent: 100,
      },
      { incomeCostLines: deficitLines, usdToChf: 0.9 },
    )
    expect(amount).toBe(0)
  })

  it('withResolvedDepositAmounts feeds cashFromDeposits', () => {
    const p = basePortfolio({
      deposits: [
        newOpeningDeposit(0, 2026),
        {
          id: 'd2',
          year: 2027,
          amount: 0,
          source: 'surplus',
          surplusScenarioId: 'sc-1',
          surplusPercent: 50,
        },
      ],
    })
    // 80k * 50% = 40k CHF / 0.8 = 50k USD
    const resolved = withResolvedDepositAmounts(p, {
      incomeCostLines: lines,
      usdToChf: 0.8,
    })
    expect(cashFromDeposits(resolved, 2027)).toBeCloseTo(50_000, 6)
  })
})

describe('targetCompoundValue', () => {
  const empty = basePortfolio({ deposits: [newOpeningDeposit(0, 2026)], holdings: [] })

  it('is the anchor at the labeled year; later years compound then add cash', () => {
    expect(
      targetCompoundValue(100_000, 7, 2026, 2026, { isNow: true, year: null }, empty),
    ).toBeNull()
    expect(
      targetCompoundValue(100_000, 7, 2026, 2026, { isNow: false, year: 2026 }, empty),
    ).toBe(100_000)
    expect(
      targetCompoundValue(100_000, 7, 2026, 2026, { isNow: false, year: 2027 }, empty),
    ).toBeCloseTo(107_000, 6)
    expect(
      targetCompoundValue(100_000, 7, 2026, 2026, { isNow: false, year: 2028 }, empty),
    ).toBeCloseTo(100_000 * 1.07 ** 2, 6)
  })

  it('year after the anchor compounds then adds scheduled deposits; perpetual only after last projection', () => {
    const p = basePortfolio({
      deposits: [
        newOpeningDeposit(10_000, 2026),
        { id: 'd1', year: 2027, amount: 2_000 },
        { id: 'd2', year: 2028, amount: 500 },
      ],
      holdings: [],
      perpetualYearlyDeposit: { amount: 1_000, source: 'fixed' },
    })
    const lastStated = 2028
    // 2026: 10000 (anchor)
    // 2027: 10000 * 1.1 + 2000 = 13000 (no perpetual while projections remain)
    // 2028: 13000 * 1.1 + 500 = 14800
    // 2029: 14800 * 1.1 + 1000 perpetual = 17280
    expect(
      targetCompoundValue(10_000, 10, 2026, 2026, { isNow: false, year: 2026 }, p, lastStated),
    ).toBe(10_000)
    expect(
      targetCompoundValue(10_000, 10, 2026, 2026, { isNow: false, year: 2027 }, p, lastStated),
    ).toBeCloseTo(13_000, 6)
    expect(
      targetCompoundValue(10_000, 10, 2026, 2026, { isNow: false, year: 2028 }, p, lastStated),
    ).toBeCloseTo(14_800, 6)
    expect(
      targetCompoundValue(10_000, 10, 2026, 2026, { isNow: false, year: 2029 }, p, lastStated),
    ).toBeCloseTo(17_280, 6)
    expect(
      targetCompoundValue(10_000, 10, 2026, 2027, { isNow: true, year: null }, p, lastStated),
    ).toBeNull()
  })

  it('skips years before the anchor and invalid amounts', () => {
    expect(
      targetCompoundValue(100_000, 7, 2026, 2026, { isNow: false, year: 2025 }, empty),
    ).toBeNull()
    expect(
      targetCompoundValue(100_000, 7, 2028, 2026, { isNow: true, year: null }, empty),
    ).toBeNull()
    expect(
      targetCompoundValue(0, 7, 2026, 2026, { isNow: false, year: 2026 }, empty),
    ).toBeNull()
  })

  it('uses Money-in as cash in past years when compounding from an older base', () => {
    const p = basePortfolio({
      deposits: [newOpeningDeposit(0, 2026), { id: 'd1', year: 2026, amount: 9_999 }],
      holdings: [],
    })
    const moneyIn = {
      version: 1 as const,
      currency: 'USD' as const,
      byYear: { '2025': 2_000, '2026': 3_000 },
    }
    // 2024: 10000 (anchor). 2025 is past vs currentYear 2026 → + money-in 2000
    // 2025: 10000 * 1.1 + 2000 = 13000
    // 2026 current: scheduled deposit 9999 (not money-in 3000)
    // 2026: 13000 * 1.1 + 9999 = 24299
    expect(
      targetCompoundValue(
        10_000, 10, 2024, 2026, { isNow: false, year: 2024 }, p, 2028, moneyIn,
      ),
    ).toBe(10_000)
    expect(
      targetCompoundValue(
        10_000, 10, 2024, 2026, { isNow: false, year: 2025 }, p, 2028, moneyIn,
      ),
    ).toBeCloseTo(13_000, 6)
    expect(
      targetCompoundValue(
        10_000, 10, 2024, 2026, { isNow: false, year: 2026 }, p, 2028, moneyIn,
      ),
    ).toBeCloseTo(24_299, 6)
  })

  it('explains one year-end step from the prior target', () => {
    const p = basePortfolio({
      deposits: [newOpeningDeposit(0, 2026), { id: 'd1', year: 2027, amount: 2_000 }],
      holdings: [],
    })
    const anchor = targetCompoundStep(10_000, 10, 2026, 2026, 2026, p, 2028)
    expect(anchor).toMatchObject({ isAnchor: true, targetUsd: 10_000, cashUsd: 0 })
    const step = targetCompoundStep(10_000, 10, 2026, 2026, 2027, p, 2028)
    expect(step).toMatchObject({
      isAnchor: false,
      priorUsd: 10_000,
      grownUsd: 11_000,
      cashUsd: 2_000,
      cashLabel: 'Deposits',
      targetUsd: 13_000,
    })
    expect(targetCompoundStep(10_000, 10, 2026, 2026, 2026, p, 2028)).toBeTruthy()
    expect(
      targetCompoundStep(10_000, 10, 2026, 2026, 2025, p, 2028),
    ).toBeNull()
  })
})

describe('growthExCash and cagrFrom', () => {
  it('treats cash as added after growth', () => {
    expect(growthExCash(12_000, 10_000, 1_000)).toBeCloseTo(0.1, 10)
    expect(growthExCash(11_000, 10_000, 0)).toBeCloseTo(0.1, 10)
    expect(growthExCash(10_000, 0, 0)).toBeNull()
  })

  it('is the annualized rate from the start amount', () => {
    expect(cagrFrom(12_100, 10_000, 2)).toBeCloseTo(0.1, 10)
    expect(cagrFrom(10_000, 10_000, 3)).toBeCloseTo(0, 10)
    expect(cagrFrom(10_000, 10_000, 0)).toBeNull()
  })

  it('strips each year’s cash before annualizing', () => {
    const totals = new Map([
      [2024, 10_000],
      [2025, 12_000],
      [2026, 14_200],
    ])
    expect(cagrExCash(totals, () => 1_000, 2024, 2026)).toBeCloseTo(0.1, 10)
    // Naive end/start CAGR would be ~19%
    expect(cagrFrom(14_200, 10_000, 2)).toBeGreaterThan(0.18)
  })

  it('uses the start amount as prior, including the first actual year', () => {
    const totals = new Map([
      [2024, 12_000],
      [2025, 14_200],
    ])
    const cash = () => 1_000
    // First year-end vs start: no cash strip → 12000/10000 − 1 = 20%
    expect(cagrExCashFromStart(10_000, totals, cash, 2024, 2024)).toBeCloseTo(0.2, 10)
    // Then 2025 strips cash: (14200 − 1000) / 12000 − 1 = 10%
    expect(cagrExCashFromStart(10_000, totals, cash, 2024, 2025)).toBeCloseTo(
      Math.sqrt(1.2 * 1.1) - 1,
      10,
    )
  })
})

describe('sortPortfolioEquityRows', () => {
  const equity = (key: string, label: string): PortfolioGridRow => ({
    key,
    kind: 'equity',
    label,
    holdingId: key,
    values: [],
  })

  it('sorts by value descending with nulls last', () => {
    const rows = [equity('a', 'AAA'), equity('b', 'BBB'), equity('c', 'CCC')]
    const valueFor = (r: PortfolioGridRow) =>
      r.key === 'a' ? 100 : r.key === 'b' ? null : 500
    const sorted = sortPortfolioEquityRows(rows, 'value', 'desc', valueFor)
    expect(sorted.map((r) => r.key)).toEqual(['c', 'a', 'b'])
  })

  it('sorts by label ascending', () => {
    const rows = [equity('z', 'ZZZ'), equity('a', 'AAA'), equity('m', 'MMM')]
    const sorted = sortPortfolioEquityRows(rows, 'label', 'asc', () => null)
    expect(sorted.map((r) => r.label)).toEqual(['AAA', 'MMM', 'ZZZ'])
  })
})

describe('orderPortfolioGridDisplayRows', () => {
  it('keeps cash and total after sorted equity', () => {
    const grid: PortfolioGrid = {
      years: [2026],
      totals: [1000],
      lastStatedYear: 2026,
      rows: [
        { key: 'h2', kind: 'equity', label: 'B', holdingId: 'h2', values: [200] },
        { key: 'h1', kind: 'equity', label: 'A', holdingId: 'h1', values: [800] },
        { key: 'cash', kind: 'cash', label: 'Cash', values: [50] },
        {
          key: 'perpetual-growth',
          kind: 'growth',
          label: 'Growth 5%/yr',
          values: [null],
        },
        { key: 'total', kind: 'total', label: 'Total', values: [1000] },
      ],
    }
    const sortedEquity = sortPortfolioEquityRows(
      grid.rows,
      'value',
      'desc',
      (r) => (r.key === 'h1' ? 800 : 200),
    )
    const display = orderPortfolioGridDisplayRows(grid, sortedEquity)
    expect(display.map((r) => r.key)).toEqual([
      'h1',
      'h2',
      'cash',
      'perpetual-growth',
      'total',
    ])
  })
})
