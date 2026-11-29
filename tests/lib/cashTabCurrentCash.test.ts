import { describe, expect, it } from 'vitest'
import { cashTabCurrentCashDisplay } from '../../src/lib/portfolioCashTab'
import { getOpeningCash, newPortfolio } from '../../src/lib/portfolio'
import { toDisplay } from '../../src/lib/fx'

describe('cashTabCurrentCashDisplay', () => {
  it('matches Cash tab Current cash summary (opening only)', () => {
    const portfolio = {
      ...newPortfolio('P'),
      id: 'p1',
      deposits: [
        {
          id: 'd1',
          year: 2026,
          amount: 25_000,
          isOpening: true,
          source: 'fixed' as const,
          currency: 'USD' as const,
        },
      ],
    }
    const openingUsd = getOpeningCash(portfolio)
    expect(cashTabCurrentCashDisplay(portfolio, 'USD', null)).toBe(openingUsd)
    expect(cashTabCurrentCashDisplay(portfolio, 'CHF', 0.9)).toBe(
      toDisplay(openingUsd, 'CHF', 0.9),
    )
  })
})