import { describe, expect, it } from 'vitest'
import { GoalGapChartTradeTooltip } from '../../src/components/projections/GoalGapChartTradeTooltip'
import {
  TARGET_CAGR_LINE_COLOR,
  TARGET_CAGR_SERIES_KEY,
} from '../../src/lib/goalGap'

describe('GoalGapChartTradeTooltip', () => {
  it('sorts series rows by value descending and renders color dots', () => {
    const el = GoalGapChartTradeTooltip({
      active: true,
      label: '2025-06-01',
      metric: 'cagr',
      targetSeriesName: 'Target CAGR',
      valueLabel: 'CAGR',
      tradeMarkers: [],
      showTrades: false,
      payload: [
        {
          dataKey: 's1',
          name: 'HIMS / Base',
          value: 0.08,
          color: '#38bdf8',
        },
        {
          dataKey: TARGET_CAGR_SERIES_KEY,
          name: 'Target CAGR',
          value: 0.15,
        },
        {
          dataKey: 's2',
          name: 'ACME / Bull',
          value: 0.12,
          color: '#34d399',
        },
      ],
    })
    expect(el).not.toBeNull()
    const text = JSON.stringify(el)
    const targetIdx = text.indexOf('Target CAGR')
    const acmeIdx = text.indexOf('ACME / Bull')
    const himsIdx = text.indexOf('HIMS / Base')
    expect(targetIdx).toBeLessThan(acmeIdx)
    expect(acmeIdx).toBeLessThan(himsIdx)
    expect(text).toContain('#38bdf8')
    expect(text).toContain('#34d399')
    expect(text).toContain(TARGET_CAGR_LINE_COLOR)
  })

  it('keeps the Trades block unchanged below series rows', () => {
    const el = GoalGapChartTradeTooltip({
      active: true,
      label: '2024-01-05',
      metric: 'upside',
      targetSeriesName: 'Target return',
      valueLabel: 'Remaining upside',
      showTrades: true,
      tradeMarkers: [
        {
          id: 'm1',
          chartDate: '2024-01-05',
          tradeDate: '2024-01-05',
          seriesKey: 's1',
          side: 'buy',
          symbol: 'HIMS',
          shares: 10,
          price: 12,
          fees: 0,
          currency: 'USD',
          y: 0.2,
          instrument: 'equity',
          event: 'trade',
        },
      ],
      payload: [
        { dataKey: 's1', name: 'HIMS / Base', value: 0.25, color: '#f472b6' },
      ],
    })
    const text = JSON.stringify(el)
    expect(text).toContain('Trades')
    expect(text.indexOf('Remaining upside')).toBeLessThan(text.indexOf('Trades'))
    expect(text).toContain('Buy')
  })
})