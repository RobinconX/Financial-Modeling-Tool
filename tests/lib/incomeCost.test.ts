import { describe, expect, it } from 'vitest'
import {
  amountInMonth,
  buildMonthlySchedule,
  buildScenarioSankeyData,
  copyScenarioAsNew,
  openingCashForMonthlyScenario,
  scenarioForCalendarYear,
  DEFAULT_CASHFLOW_TABLE_SORT,
  formatPaymentScheduleSummary,
  isStaleIncomeCostScenarioId,
  monthlyFromYearly,
  moveScenario,
  newScenario,
  parseCashflowTableSort,
  scenarioTotals,
  setAmountFromMonthly,
  setAmountFromYearly,
  orderedLinesForBudgetTable,
  sortLines,
  yearlyFromMonthly,
} from '../../src/lib/incomeCost'
import type {
  CashflowLine,
  CashflowScenario,
  SavingsAccount,
  WorkingBalanceDraw,
} from '../../src/types'

function line(
  partial: Partial<CashflowLine> & Pick<CashflowLine, 'kind' | 'scenarioId'>,
): CashflowLine {
  return {
    id: partial.id ?? crypto.randomUUID(),
    name: partial.name ?? '',
    detail: partial.detail,
    cadence: partial.cadence ?? 'recurring',
    yearlyAmount: partial.yearlyAmount ?? 0,
    lastEdited: partial.lastEdited,
    kind: partial.kind,
    scenarioId: partial.scenarioId,
    months: partial.months ?? [],
  }
}

describe('monthly / yearly conversion', () => {
  it('converts both ways', () => {
    expect(yearlyFromMonthly(800)).toBe(9600)
    expect(monthlyFromYearly(12000)).toBe(1000)
  })

  it('setAmountFromMonthly updates yearly', () => {
    const l = setAmountFromMonthly(line({ kind: 'cost', scenarioId: 's1' }), 500)
    expect(l.yearlyAmount).toBe(6000)
    expect(l.lastEdited).toBe('monthly')
  })

  it('setAmountFromYearly updates yearly', () => {
    const l = setAmountFromYearly(line({ kind: 'income', scenarioId: 's1' }), 24000)
    expect(l.yearlyAmount).toBe(24000)
    expect(l.lastEdited).toBe('yearly')
  })
})

describe('isStaleIncomeCostScenarioId', () => {
  const scenarios: CashflowScenario[] = [{ id: 'live', name: 'Base', sortOrder: 0, year: 2026 }]

  it('is false for empty id', () => {
    expect(isStaleIncomeCostScenarioId('', scenarios)).toBe(false)
    expect(isStaleIncomeCostScenarioId(null, scenarios)).toBe(false)
  })

  it('is false when scenario exists', () => {
    expect(isStaleIncomeCostScenarioId('live', scenarios)).toBe(false)
  })

  it('is true when scenario id is orphaned', () => {
    expect(isStaleIncomeCostScenarioId('deleted-id', scenarios)).toBe(true)
  })
})

describe('scenarioTotals', () => {
  const sid = 's1'
  const lines: CashflowLine[] = [
    line({
      kind: 'cost',
      scenarioId: sid,
      name: 'Rent',
      yearlyAmount: 24000,
      cadence: 'recurring',
    }),
    line({
      kind: 'cost',
      scenarioId: sid,
      name: 'Trip',
      yearlyAmount: 3000,
      cadence: 'one-time',
    }),
    line({
      kind: 'income',
      scenarioId: sid,
      name: 'Salary',
      yearlyAmount: 120000,
      cadence: 'recurring',
    }),
    line({
      kind: 'income',
      scenarioId: 'other',
      name: 'Other',
      yearlyAmount: 1000,
      cadence: 'recurring',
    }),
  ]

  it('aggregates only selected scenario', () => {
    const t = scenarioTotals(lines, sid)
    expect(t.costRecurringYearly).toBe(24000)
    expect(t.costOneTimeYearly).toBe(3000)
    expect(t.costYearly).toBe(27000)
    expect(t.costMonthly).toBe(2000)
    expect(t.incomeYearly).toBe(120000)
    expect(t.incomeMonthly).toBe(10000)
    expect(t.netYearly).toBe(93000)
    expect(t.netMonthly).toBe(8000)
  })
})

describe('amountInMonth / buildMonthlySchedule', () => {
  const sid = 's1'

  it('spreads recurring evenly; one-time only in set month', () => {
    const salary = line({
      kind: 'income',
      scenarioId: sid,
      yearlyAmount: 120_000,
      cadence: 'recurring',
    })
    const trip = line({
      kind: 'cost',
      scenarioId: sid,
      yearlyAmount: 3_000,
      cadence: 'one-time',
      months: [6],
    })
    expect(amountInMonth(salary, 1)).toBeCloseTo(10_000, 6)
    expect(amountInMonth(salary, 12)).toBeCloseTo(10_000, 6)
    expect(amountInMonth(trip, 6)).toBe(3_000)
    expect(amountInMonth(trip, 5)).toBe(0)
    expect(amountInMonth({ ...trip, months: [] }, 6)).toBeCloseTo(250, 6)

    const sched = buildMonthlySchedule([salary, trip], sid)
    expect(sched).toHaveLength(12)
    expect(sched[0]!.income).toBeCloseTo(10_000, 6)
    expect(sched[0]!.cost).toBe(0)
    expect(sched[5]!.cost).toBeCloseTo(3_000, 6)
    expect(sched[5]!.net).toBeCloseTo(7_000, 6)
    // After June: balance accumulates
    expect(sched[11]!.balance).toBeCloseTo(120_000 - 3_000, 4)
  })

  it('single selected month gets full yearly amount', () => {
    const insurance = line({
      kind: 'cost',
      scenarioId: sid,
      yearlyAmount: 12_000,
      cadence: 'recurring',
      months: [3],
    })
    expect(amountInMonth(insurance, 2)).toBe(0)
    expect(amountInMonth(insurance, 3)).toBe(12_000)
    expect(amountInMonth(insurance, 4)).toBe(0)
    const sched = buildMonthlySchedule([insurance], sid)
    expect(sched[2]!.cost).toBe(12_000)
    expect(sched[11]!.balance).toBeCloseTo(-12_000, 4)
  })

  it('splits yearly across selected months; remainder on last month', () => {
    const quarterly = line({
      kind: 'cost',
      scenarioId: sid,
      yearlyAmount: 10_000,
      cadence: 'recurring',
      months: [1, 4, 7, 11],
    })
    expect(amountInMonth(quarterly, 1)).toBe(2500)
    expect(amountInMonth(quarterly, 4)).toBe(2500)
    expect(amountInMonth(quarterly, 7)).toBe(2500)
    expect(amountInMonth(quarterly, 11)).toBe(2500)
    expect(amountInMonth(quarterly, 2)).toBe(0)

    const odd = line({
      kind: 'income',
      scenarioId: sid,
      yearlyAmount: 100,
      months: [1, 4, 7],
    })
    expect(amountInMonth(odd, 1)).toBe(33.33)
    expect(amountInMonth(odd, 4)).toBe(33.33)
    expect(amountInMonth(odd, 7)).toBe(33.34)
    const sum =
      amountInMonth(odd, 1) + amountInMonth(odd, 4) + amountInMonth(odd, 7)
    expect(sum).toBeCloseTo(100, 6)
  })

  it('formatPaymentScheduleSummary', () => {
    expect(formatPaymentScheduleSummary([])).toBe('Monthly')
    expect(formatPaymentScheduleSummary([1, 4, 7, 11])).toBe('Jan, Apr, Jul, Nov')
  })

  it('buildMonthlySchedule places split inflow only on selected months (Jan/Apr/Jul/Nov)', () => {
    const salary = line({
      kind: 'income',
      scenarioId: sid,
      name: 'Salary',
      yearlyAmount: 120_000,
      months: [1, 4, 7, 11],
    })
    const sched = buildMonthlySchedule([salary], sid)
    expect(sched).toHaveLength(12)
    for (const idx of [0, 3, 6, 10]) {
      expect(sched[idx]!.label).toMatch(/Jan|Apr|Jul|Nov/)
      expect(sched[idx]!.income).toBe(30_000)
    }
    for (const idx of [1, 2, 4, 5, 7, 8, 9, 11]) {
      expect(sched[idx]!.income).toBe(0)
    }
    expect(sched.reduce((s, r) => s + r.income, 0)).toBe(120_000)
  })

  it('draws reduce balanceAfterDraws only; not budget net', () => {
    const salary = line({
      kind: 'income',
      scenarioId: sid,
      yearlyAmount: 12_000,
      cadence: 'recurring',
    })
    const draws = [
      {
        id: 'd1',
        scenarioId: sid,
        name: 'Vacation',
        sortOrder: 0,
        amounts: [0, 0, 2000, 0, 0, 0, 0, 0, 0, 0, 0, 0],
      },
    ]
    const sched = buildMonthlySchedule([salary], sid, draws)
    expect(sched[0]!.income).toBeCloseTo(1000, 6)
    expect(sched[0]!.draw).toBe(0)
    expect(sched[0]!.balance).toBeCloseTo(1000, 6)
    expect(sched[0]!.balanceAfterDraws).toBeCloseTo(1000, 6)
    expect(sched[2]!.draw).toBe(2000)
    expect(sched[2]!.balance).toBeCloseTo(3000, 6)
    expect(sched[2]!.balanceAfterDraws).toBeCloseTo(1000, 6)
    // Annual totals ignore draws
    const t = scenarioTotals([salary], sid)
    expect(t.incomeYearly).toBe(12_000)
    expect(t.costYearly).toBe(0)
  })

  it('opening cash seeds both working balances', () => {
    const salary = line({
      kind: 'income',
      scenarioId: sid,
      yearlyAmount: 12_000,
      cadence: 'recurring',
    })
    const sched = buildMonthlySchedule([salary], sid, [], 5_000)
    expect(sched[0]!.balance).toBeCloseTo(6_000, 6)
    expect(sched[0]!.balanceAfterDraws).toBeCloseTo(6_000, 6)
    expect(sched[11]!.balance).toBeCloseTo(17_000, 6)
  })
})

describe('openingCashForMonthlyScenario', () => {
  function cashAcc(actuals: Record<string, number>): SavingsAccount {
    return {
      id: 'savings-cash',
      name: 'Cash',
      sortOrder: 0,
      role: 'cash',
      actuals,
      contribution: 0,
      cadence: 'monthly',
      annualRatePercent: 0,
      compoundUntilYear: null,
      contributeUntilYear: null,
    }
  }

  function scen(
    id: string,
    year: number,
    sortOrder: number,
    name = id,
  ): CashflowScenario {
    return { id, name, year, sortOrder }
  }

  it('uses prior-year Dec after draws instead of Savings actuals', () => {
    const s2026 = scen('y26', 2026, 0)
    const s2027 = scen('y27', 2027, 1)
    const salary = line({
      kind: 'income',
      scenarioId: s2026.id,
      yearlyAmount: 12_000,
      cadence: 'recurring',
    })
    const draws: WorkingBalanceDraw[] = [
      {
        id: 'd1',
        scenarioId: s2026.id,
        name: 'Trip',
        sortOrder: 0,
        amounts: [0, 0, 0, 0, 0, 0, 4_000, 0, 0, 0, 0, 0],
      },
    ]
    const savings = [cashAcc({ '2025-12': 15_500 })]
    const open2026 = openingCashForMonthlyScenario(
      [s2026, s2027],
      [salary],
      draws,
      savings,
      2026,
    )
    expect(open2026.sourceHint).toBe('From Savings actuals')
    expect(open2026.balance).toBe(15_500)

    const open2027 = openingCashForMonthlyScenario(
      [s2026, s2027],
      [salary],
      draws,
      savings,
      2027,
    )
    // 15_500 + 12_000 net − 4_000 draw
    expect(open2027.balance).toBe(23_500)
    expect(open2027.sourceHint).toBe('From 2026 budget (after draws)')
    expect(open2027.hint).toBeNull()
  })

  it('chains across multiple budget years', () => {
    const s2025 = scen('y25', 2025, 0)
    const s2026 = scen('y26', 2026, 1)
    const s2027 = scen('y27', 2027, 2)
    const line26 = line({
      id: 'inc26',
      kind: 'income',
      scenarioId: s2026.id,
      yearlyAmount: 6_000,
      cadence: 'recurring',
    })
    const savings = [cashAcc({ '2024-12': 1_000 })]
    const open2027 = openingCashForMonthlyScenario(
      [s2025, s2026, s2027],
      [line26],
      [],
      savings,
      2027,
    )
    // 2026 opens from savings 1k (no 2025 scenario lines) + 6k net
    expect(open2027.balance).toBe(7_000)
    expect(open2027.sourceHint).toBe('From 2026 budget (after draws)')
  })

  it('scenarioForCalendarYear picks lowest sortOrder', () => {
    const a = scen('a', 2026, 2, 'B')
    const b = scen('b', 2026, 0, 'A')
    expect(scenarioForCalendarYear([a, b], 2026)?.id).toBe('b')
  })
})

describe('orderedLinesForBudgetTable', () => {
  const sid = 's1'

  it('orders recurring then one-time within each block', () => {
    const lines: CashflowLine[] = [
      line({
        id: 'ot',
        kind: 'income',
        scenarioId: sid,
        name: 'Bonus',
        yearlyAmount: 50_000,
        cadence: 'one-time',
      }),
      line({
        id: 'r-low',
        kind: 'income',
        scenarioId: sid,
        name: 'Side',
        yearlyAmount: 10_000,
        cadence: 'recurring',
      }),
      line({
        id: 'r-high',
        kind: 'income',
        scenarioId: sid,
        name: 'Salary',
        yearlyAmount: 120_000,
        cadence: 'recurring',
      }),
    ]
    const ordered = orderedLinesForBudgetTable(lines, sid, 'income', {
      key: 'yearly',
      dir: 'desc',
    })
    expect(ordered.map((l) => l.id)).toEqual(['r-high', 'r-low', 'ot'])
  })

  it('uses name sort inside each cadence block', () => {
    const lines: CashflowLine[] = [
      line({
        id: 'b',
        kind: 'cost',
        scenarioId: sid,
        name: 'Zebra',
        yearlyAmount: 100,
        cadence: 'recurring',
      }),
      line({
        id: 'a',
        kind: 'cost',
        scenarioId: sid,
        name: 'Apple',
        yearlyAmount: 500,
        cadence: 'recurring',
      }),
    ]
    const ordered = orderedLinesForBudgetTable(lines, sid, 'cost', { key: 'name', dir: 'asc' })
    expect(ordered.map((l) => l.name)).toEqual(['Apple', 'Zebra'])
  })
})

describe('sortLines', () => {
  const lines: CashflowLine[] = [
    line({ kind: 'cost', scenarioId: 's', name: 'Zebra', yearlyAmount: 100 }),
    line({ kind: 'cost', scenarioId: 's', name: 'Apple', yearlyAmount: 500 }),
  ]

  it('sorts by name', () => {
    const s = sortLines(lines, 'name', 'asc')
    expect(s.map((l) => l.name)).toEqual(['Apple', 'Zebra'])
  })

  it('sorts by yearly desc', () => {
    const s = sortLines(lines, 'yearly', 'desc')
    expect(s[0].name).toBe('Apple')
  })
})

describe('parseCashflowTableSort', () => {
  it('defaults to yearly desc', () => {
    expect(parseCashflowTableSort(null)).toEqual(DEFAULT_CASHFLOW_TABLE_SORT)
    expect(DEFAULT_CASHFLOW_TABLE_SORT).toEqual({ key: 'yearly', dir: 'desc' })
  })

  it('accepts valid prefs and rejects junk', () => {
    expect(parseCashflowTableSort({ key: 'name', dir: 'asc' })).toEqual({
      key: 'name',
      dir: 'asc',
    })
    expect(parseCashflowTableSort({ key: 'monthly', dir: 'asc' })).toEqual({
      key: 'monthly',
      dir: 'asc',
    })
    expect(parseCashflowTableSort({ key: 'nope', dir: 'sideways' })).toEqual(
      DEFAULT_CASHFLOW_TABLE_SORT,
    )
  })
})

describe('copyScenarioAsNew', () => {
  it('clones lines into a new scenario with new ids', () => {
    const scenarios: CashflowScenario[] = [newScenario('Base', 0)]
    const sid = scenarios[0].id
    const lines = [
      line({ id: 'a', kind: 'cost', scenarioId: sid, name: 'Food', yearlyAmount: 6000 }),
    ]
    const result = copyScenarioAsNew(scenarios, lines, sid, 'Copy of Base')
    expect(result.scenarios).toHaveLength(2)
    expect(result.newScenario.name).toBe('Copy of Base')
    const cloned = result.lines.filter((l) => l.scenarioId === result.newScenario.id)
    expect(cloned).toHaveLength(1)
    expect(cloned[0].id).not.toBe('a')
    expect(cloned[0].name).toBe('Food')
    expect(result.lines.filter((l) => l.scenarioId === sid)).toHaveLength(1)
  })
})

describe('moveScenario', () => {
  it('swaps order with neighbor', () => {
    const scenarios = [newScenario('A', 0), newScenario('B', 1), newScenario('C', 2)]
    const next = moveScenario(scenarios, scenarios[1].id, 'up')
    const ordered = [...next].sort((a, b) => a.sortOrder - b.sortOrder)
    expect(ordered.map((s) => s.name)).toEqual(['B', 'A', 'C'])
  })
})

describe('buildScenarioSankeyData', () => {
  it('returns null when empty', () => {
    expect(buildScenarioSankeyData([], 's')).toBeNull()
  })

  it('builds balanced income → pool → costs + leftover', () => {
    const sid = 's1'
    const lines = [
      line({ id: 'i1', kind: 'income', scenarioId: sid, name: 'Job', yearlyAmount: 100 }),
      line({ id: 'c1', kind: 'cost', scenarioId: sid, name: 'Rent', yearlyAmount: 40 }),
    ]
    const data = buildScenarioSankeyData(lines, sid)
    expect(data).not.toBeNull()
    const pool = data!.nodes.findIndex((n) => n.kind === 'pool')
    expect(pool).toBeGreaterThanOrEqual(0)
    const intoPool = data!.links
      .filter((l) => l.target === pool)
      .reduce((s, l) => s + l.value, 0)
    const outOfPool = data!.links
      .filter((l) => l.source === pool)
      .reduce((s, l) => s + l.value, 0)
    expect(intoPool).toBeCloseTo(100)
    expect(outOfPool).toBeCloseTo(100) // 40 cost + 60 leftover
    expect(data!.nodes.some((n) => n.kind === 'leftover')).toBe(true)
  })

  it('orders position nodes like Budget table sort (recurring then one-time)', () => {
    const sid = 's1'
    const lines = [
      line({
        id: 'i-ot',
        kind: 'income',
        scenarioId: sid,
        name: 'Bonus',
        yearlyAmount: 5_000,
        cadence: 'one-time',
      }),
      line({
        id: 'i-r2',
        kind: 'income',
        scenarioId: sid,
        name: 'Side',
        yearlyAmount: 10_000,
        cadence: 'recurring',
      }),
      line({
        id: 'i-r1',
        kind: 'income',
        scenarioId: sid,
        name: 'Salary',
        yearlyAmount: 100_000,
        cadence: 'recurring',
      }),
      line({
        id: 'c-ot',
        kind: 'cost',
        scenarioId: sid,
        name: 'Trip',
        yearlyAmount: 2_000,
        cadence: 'one-time',
      }),
      line({
        id: 'c-r1',
        kind: 'cost',
        scenarioId: sid,
        name: 'Rent',
        yearlyAmount: 30_000,
        cadence: 'recurring',
      }),
      line({
        id: 'c-r2',
        kind: 'cost',
        scenarioId: sid,
        name: 'Food',
        yearlyAmount: 12_000,
        cadence: 'recurring',
      }),
      line({
        id: 'c-zero',
        kind: 'cost',
        scenarioId: sid,
        name: 'Empty',
        yearlyAmount: 0,
        cadence: 'recurring',
      }),
    ]
    const data = buildScenarioSankeyData(lines, sid, {
      incomeSort: { key: 'yearly', dir: 'desc' },
      costSort: { key: 'name', dir: 'asc' },
    })!
    const incomeIds = data.nodes
      .filter((n) => n.kind === 'income')
      .map((n) => n.name.replace(/^in-/, ''))
    const costIds = data.nodes
      .filter((n) => n.kind === 'cost')
      .map((n) => n.name.replace(/^out-/, ''))
    expect(incomeIds).toEqual(['i-r1', 'i-r2', 'i-ot'])
    expect(costIds).toEqual(['c-r2', 'c-r1', 'c-ot'])
    expect(costIds).not.toContain('c-zero')
    const costNames = data.nodes.filter((n) => n.kind === 'cost').map((n) => n.displayName)
    expect(costNames[costNames.length - 1]).toContain('Trip')
    const leftoverIdx = data.nodes.findIndex((n) => n.kind === 'leftover')
    const lastCostIdx = data.nodes.map((n) => n.kind).lastIndexOf('cost')
    expect(leftoverIdx).toBeGreaterThan(lastCostIdx)
  })
})
