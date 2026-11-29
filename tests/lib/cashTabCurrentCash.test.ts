import { describe, expect, it } from 'vitest'
import { cashTabCurrentCashDisplay } from '../../src/lib/portfolioCashTab'
import {
  newOpeningDeposit,
  newPortfolio,
  openingCashDisplay,
} from '../../src/lib/portfolio'

describe('cashTabCurrentCashDisplay', () => {
  it('matches openingCashDisplay (Cash tab opening row)', () => {
    const portfolio = {
      ...newPortfolio('P'),
      id: 'p1',
      deposits: [
        {
          ...newOpeningDeposit(25_000, 2026),
          currency: 'USD' as const,
        },
      ],
    }
    expect(cashTabCurrentCashDisplay(portfolio, 'USD', null)).toBe(
      openingCashDisplay(portfolio, 'USD', null),
    )
    expect(cashTabCurrentCashDisplay(portfolio, 'CHF', 0.9)).toBe(
      openingCashDisplay(portfolio, 'CHF', 0.9),
    )
  })

  it('does not double-FX a CHF nominal opening', () => {
    const portfolio = {
      ...newPortfolio('P'),
      deposits: [{ ...newOpeningDeposit(90_000, 2026), currency: 'CHF' as const }],
    }
    expect(cashTabCurrentCashDisplay(portfolio, 'CHF', 0.9)).toBe(90_000)
  })
})