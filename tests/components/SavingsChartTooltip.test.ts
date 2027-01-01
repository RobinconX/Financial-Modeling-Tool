import { describe, expect, it } from 'vitest'
import {
  buildSavingsChartTooltipRows,
  SavingsChartTooltip,
} from '../../src/components/savings/SavingsChartTooltip'
import {
  colorForSavingsAccountIndex,
  SAVINGS_CHART_COLORS,
} from '../../src/lib/savings'

describe('buildSavingsChartTooltipRows', () => {
  const nameById = new Map([
    ['a', 'Cash'],
    ['b', 'Emergency'],
    ['c', 'Brokerage'],
  ])
  const accountIndexById = new Map([
    ['a', 0],
    ['b', 1],
    ['c', 2],
  ])

  it('sorts by value descending and drops zero balances', () => {
    const rows = buildSavingsChartTooltipRows(
      [
        { dataKey: 'a', value: 5_000 },
        { dataKey: 'b', value: 0 },
        { dataKey: 'c', value: 12_000 },
      ],
      nameById,
      accountIndexById,
    )
    expect(rows.map((r) => r.dataKey)).toEqual(['c', 'a'])
    expect(rows.every((r) => r.value !== 0)).toBe(true)
  })

  it('uses shared palette colors by account index', () => {
    const rows = buildSavingsChartTooltipRows(
      [{ dataKey: 'b', value: 100 }],
      nameById,
      accountIndexById,
    )
    expect(rows[0]?.color).toBe(colorForSavingsAccountIndex(1))
    expect(rows[0]?.color).toBe(SAVINGS_CHART_COLORS[1])
  })

  it('uses display names from nameById', () => {
    const rows = buildSavingsChartTooltipRows(
      [{ dataKey: 'c', name: 'ignored', value: 50 }],
      nameById,
      accountIndexById,
    )
    expect(rows[0]?.label).toBe('Brokerage')
  })
})

describe('SavingsChartTooltip', () => {
  it('renders swatches and keeps total across hidden zero rows', () => {
    const nameById = new Map([
      ['a', 'Cash'],
      ['b', 'Emergency'],
    ])
    const accountIndexById = new Map([
      ['a', 0],
      ['b', 1],
    ])
    const el = SavingsChartTooltip({
      active: true,
      label: 'Dec 2026',
      nameById,
      accountIndexById,
      payload: [
        {
          dataKey: 'a',
          value: 8_000,
          payload: { key: 'k', label: 'Dec 2026', kind: 'projected', total: 10_000 },
        },
        { dataKey: 'b', value: 0 },
      ],
    })
    expect(el).not.toBeNull()
    const text = JSON.stringify(el)
    expect(text.indexOf('Emergency')).toBe(-1)
    expect(text).toContain('Cash')
    expect(text).toContain(colorForSavingsAccountIndex(0))
    expect(text).toContain('10')
  })
})