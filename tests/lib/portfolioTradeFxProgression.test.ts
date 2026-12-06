import { describe, expect, it } from 'vitest'
import { usdToChfForProgressionMark } from '../../src/lib/portfolioTradeFx'
import type { PerfDisplayContext } from '../../src/lib/portfolioTradeFx'

describe('usdToChfForProgressionMark', () => {
  const ctx: PerfDisplayContext = {
    displayCurrency: 'CHF',
    usdToChf: 0.9,
    quoteCurrencyBySymbol: {},
    usdToChfByTradeDate: {
      '2026-05-19': 0.76,
      '2026-07-29': 0.78,
    },
  }

  it('carries back the latest ECB rate on or before the mark date', () => {
    expect(usdToChfForProgressionMark('2026-06-01', ctx)).toBe(0.76)
    expect(usdToChfForProgressionMark('2026-08-01', ctx)).toBe(0.78)
    expect(usdToChfForProgressionMark('2026-05-19', ctx)).toBe(0.76)
  })

  it('does not apply spot to dates before any trade-date rate', () => {
    expect(usdToChfForProgressionMark('2020-01-01', ctx)).toBe(0.9)
  })
})