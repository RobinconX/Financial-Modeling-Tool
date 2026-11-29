import { describe, expect, it } from 'vitest'
import { cashTabCurrentCashDisplay } from '../../src/lib/portfolioCashTab'
import { buildFullReturnProgression } from '../../src/lib/portfolioReturnProgression'
import type { PerfDisplayContext } from '../../src/lib/portfolioTradeFx'
import {
  newOpeningDeposit,
  newPortfolio,
  openingCashDisplay,
  openingCashUsd,
  withResolvedDepositAmounts,
} from '../../src/lib/portfolio'

describe('opening cash currency', () => {
  const chfOpeningPortfolio = () => ({
    ...newPortfolio('P'),
    id: 'p-chf',
    deposits: [
      {
        ...newOpeningDeposit(90_000, 2026),
        currency: 'CHF' as const,
      },
    ],
  })

  it('CHF stored + CHF display returns nominal', () => {
    const p = chfOpeningPortfolio()
    expect(openingCashDisplay(p, 'CHF', 0.9)).toBe(90_000)
    expect(cashTabCurrentCashDisplay(p, 'CHF', 0.9)).toBe(90_000)
  })

  it('CHF stored + USD display converts with spot', () => {
    const p = chfOpeningPortfolio()
    expect(openingCashDisplay(p, 'USD', 0.9)).toBeCloseTo(100_000, 0)
    expect(cashTabCurrentCashDisplay(p, 'USD', 0.9)).toBeCloseTo(100_000, 0)
  })

  it('openingCashUsd matches resolved deposit pipeline for chart math', () => {
    const p = chfOpeningPortfolio()
    expect(openingCashUsd(p, 0.9)).toBeCloseTo(100_000, 0)
    const resolved = withResolvedDepositAmounts(p, {
      incomeCostLines: [],
      usdToChf: 0.9,
    })
    expect(openingCashUsd(resolved, 0.9)).toBeCloseTo(100_000, 0)
  })

  it('Value chart does not add Cash tab opening to valueChartNav', () => {
    const perfCtx: PerfDisplayContext = {
      displayCurrency: 'USD',
      usdToChf: null,
      quoteCurrencyBySymbol: {},
    }
    const book = {
      ...newPortfolio('P'),
      id: 'p1',
      deposits: [{ ...newOpeningDeposit(3_000, 2024), currency: 'USD' as const }],
    }
    const trades = [
      {
        id: 't',
        portfolioId: 'p1',
        symbol: 'X',
        side: 'buy' as const,
        tradeDate: '2024-02-01',
        shares: 1,
        price: 100,
        currency: 'USD' as const,
      },
    ]
    const r = buildFullReturnProgression({
      trades,
      portfolio: book,
      scenarios: [],
      historiesBySymbol: { X: [{ date: '2024-02-01', close: 100 }] },
      asOfDate: '2024-02-01',
      perfCtx,
      externalFlows: [],
    })
    const pt = r.points.find((p) => p.date === '2024-02-01')!
    expect(openingCashDisplay(book, 'USD', null)).toBe(3_000)
    expect(pt.valueChartNav).toBeCloseTo(100, 4)
  })

  it('missing currency stays USD nominal (no silent rewrite)', () => {
    const p = {
      ...newPortfolio('P'),
      deposits: [newOpeningDeposit(50_000, 2026)],
    }
    expect(openingCashDisplay(p, 'USD', 0.9)).toBe(50_000)
    expect(openingCashDisplay(p, 'CHF', 0.9)).toBe(45_000)
    expect(openingCashUsd(p, 0.9)).toBe(50_000)
  })
})