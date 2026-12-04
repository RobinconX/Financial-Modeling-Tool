import { describe, expect, it } from 'vitest'
import { ACTIVITY_CASH_TAB_VS_VALUE_NOTE } from '../../src/lib/portfolioCashTab'
import { derivedSettlementCashToday } from '../../src/lib/portfolioDerivedCash'
import { getGuide } from '../../src/lib/teachings'
import type { PortfolioExternalCashFlow, PortfolioTrade } from '../../src/types'
import type { PerfDisplayContext } from '../../src/lib/portfolioTradeFx'
import { newOpeningDeposit, newPortfolio, openingCashDisplay } from '../../src/lib/portfolio'

const perfCtx: PerfDisplayContext = {
  displayCurrency: 'USD',
  usdToChf: null,
  quoteCurrencyBySymbol: {},
}

describe('Activity cash explainer', () => {
  it('documents both cash lines in the feature guide', () => {
    const g = getGuide('portfolio.performance.activity')
    expect(g?.status).toBe('ready')
    expect(g?.location.anchor).toBe('portfolio.performance.activity')
    expect(g?.parentId).toBe('portfolio.performance')
    expect(g?.body).toContain('Current cash (Cash tab)')
    expect(g?.body).toContain('Settlement cash today (Value chart)')
  })

  it('UI note is plain text (no markdown emphasis)', () => {
    expect(ACTIVITY_CASH_TAB_VS_VALUE_NOTE).toContain('Two cash figures on purpose')
    expect(ACTIVITY_CASH_TAB_VS_VALUE_NOTE).not.toMatch(/\*\*/)
  })

  it('cash tab opening can differ from settlement cash when only opening is set', () => {
    const portfolio = {
      ...newPortfolio('Demo'),
      id: 'p1',
      deposits: [newOpeningDeposit(50_000, 2026)],
    }
    const trades: PortfolioTrade[] = [
      {
        id: 't1',
        portfolioId: 'p1',
        symbol: 'AAPL',
        side: 'buy',
        tradeDate: '2026-01-15',
        shares: 10,
        price: 100,
        currency: 'USD',
      },
    ]
    const wires: PortfolioExternalCashFlow[] = []
    const opening = openingCashDisplay(portfolio, 'USD', null)
    const settlement = derivedSettlementCashToday(trades, '2026-01-15', wires, perfCtx)
    expect(opening).toBe(50_000)
    expect(settlement).toBeCloseTo(-1000, 4)
    expect(opening).not.toBeCloseTo(settlement, 0)
  })
})