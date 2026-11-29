import { beforeEach, describe, expect, it } from 'vitest'
import { RETURN_CHART_IMPLIED_TOP_UP_FOOTNOTE } from '../../src/components/portfolio/PortfolioReturnChart'
import {
  loadPerformanceOptionsUi,
  savePerformanceOptionsUi,
} from '../../src/lib/performancePanelUi'

const store = new Map<string, string>()

describe('return chart mode persistence', () => {
  beforeEach(() => {
    store.clear()
    Object.defineProperty(globalThis, 'localStorage', {
      configurable: true,
      value: {
        getItem: (k: string) => store.get(k) ?? null,
        setItem: (k: string, v: string) => {
          store.set(k, String(v))
        },
        removeItem: (k: string) => {
          store.delete(k)
        },
      },
    })
  })

  it('defaults to Value when nothing saved', () => {
    expect(loadPerformanceOptionsUi('book-x').returnChartMode).toBe('value')
  })

  it('uses implied top-ups footnote wording not Wire transfers', () => {
    expect(RETURN_CHART_IMPLIED_TOP_UP_FOOTNOTE).toContain('implied top-ups')
    expect(RETURN_CHART_IMPLIED_TOP_UP_FOOTNOTE).not.toContain('Wire transfers')
  })

  it('persists TWR when user switched away from default', () => {
    savePerformanceOptionsUi('book-x', {
      optionsPnlOpen: false,
      optionsByUnderlyingOpen: false,
      tradeLogKindFilter: 'all',
      returnChartMode: 'twr',
    })
    expect(loadPerformanceOptionsUi('book-x').returnChartMode).toBe('twr')
  })
})