import { describe, expect, it } from 'vitest'
import {
  buildExternalWirePeakTimeline,
  externalWirePeakNetThrough,
  externalWireNetBeforeDate,
  summarizeExternalWireTotals,
} from '../../src/lib/portfolioExternalCash'
import type { PortfolioExternalCashFlow } from '../../src/types'
import type { PerfDisplayContext } from '../../src/lib/portfolioTradeFx'

const perfCtx: PerfDisplayContext = {
  displayCurrency: 'USD',
  usdToChf: null,
  quoteCurrencyBySymbol: {},
}

const flows: PortfolioExternalCashFlow[] = [
  {
    id: 'd',
    portfolioId: 'p1',
    flowDate: '2024-01-01',
    amount: 10_000,
    direction: 'deposit',
    currency: 'USD',
  },
  {
    id: 'w',
    portfolioId: 'p1',
    flowDate: '2024-06-01',
    amount: 2000,
    direction: 'withdrawal',
    currency: 'USD',
  },
]

describe('summarizeExternalWireTotals', () => {
  it('sums deposits and withdrawals as positive magnitudes', () => {
    const t = summarizeExternalWireTotals(flows, perfCtx)
    expect(t.totalDeposits).toBe(10_000)
    expect(t.totalWithdrawals).toBe(2000)
    expect(t.net).toBe(8000)
  })
})

describe('externalWireNetBeforeDate', () => {
  it('includes only wires strictly before the chart start date', () => {
    expect(externalWireNetBeforeDate(flows, '2024-02-01', perfCtx)).toBe(10_000)
    expect(externalWireNetBeforeDate(flows, '2024-01-01', perfCtx)).toBe(0)
  })
})

describe('externalWirePeakNetThrough', () => {
  it('tracks the running peak across wire dates', () => {
    expect(externalWirePeakNetThrough(flows, '2024-12-31', perfCtx)).toBe(10_000)
    expect(externalWirePeakNetThrough(flows, '2024-03-01', perfCtx)).toBe(10_000)
  })

  it('buildExternalWirePeakTimeline marks the peak deposit day', () => {
    const rows = buildExternalWirePeakTimeline(flows, '2024-12-31', perfCtx)
    const peak = rows.find((r) => r.isPeak)
    expect(peak?.runningTotal).toBe(10_000)
    expect(rows.at(-1)?.runningTotal).toBe(8000)
  })
})