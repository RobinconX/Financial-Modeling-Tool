import { createElement } from 'react'
import { describe, expect, it } from 'vitest'
import { renderToStaticMarkup } from 'react-dom/server'
import { PerformanceHeldMismatchBanner } from '../../src/components/portfolio/PerformanceHeldMismatchBanner'
import {
  hasPerformanceHeldMismatchWarnings,
  performanceHeldMismatchSummary,
} from '../../src/lib/performanceHeldMismatchWarnings'
import { equityLedgerPositionMismatchWarnings } from '../../src/lib/portfolioPerformanceBreakdown'
import { newPortfolio } from '../../src/lib/portfolio'
import { normalizePortfolioTrade } from '../../src/lib/portfolioTrades'

const PORT_ID = '11111111-1111-4111-8111-111111111111'

describe('equityLedgerPositionMismatchWarnings', () => {
  it('flags ledger shares that differ from Positions', () => {
    const trade = normalizePortfolioTrade({
      portfolioId: PORT_ID,
      symbol: 'FUBO',
      side: 'buy',
      tradeDate: '2025-03-01',
      shares: 16.6667,
      price: 41.04,
      currency: 'USD',
    })!
    const book = {
      ...newPortfolio('Test'),
      id: PORT_ID,
      holdings: [
        {
          id: 'h-fubo',
          symbol: 'FUBO',
          sharesHeld: 10,
          scenarioId: null,
          basis: 'easy' as const,
          yearOverrides: [],
          manualCurrentPrice: 5,
          manualOnly: true,
        },
      ],
    }
    const warnings = equityLedgerPositionMismatchWarnings(
      book,
      [trade],
      '2026-06-01',
    )
    expect(warnings).toHaveLength(1)
    expect(warnings[0]).toContain('FUBO')
    expect(warnings[0]).toContain('16.6667')
    expect(warnings[0]).toContain('10.0000')
  })

  it('flags ledger shares with no matching Position row', () => {
    const trade = normalizePortfolioTrade({
      portfolioId: PORT_ID,
      symbol: 'PLTR',
      side: 'buy',
      tradeDate: '2025-03-01',
      shares: 50,
      price: 20,
      currency: 'USD',
    })!
    const book = { ...newPortfolio('Test'), id: PORT_ID, holdings: [] }
    const warnings = equityLedgerPositionMismatchWarnings(
      book,
      [trade],
      '2026-06-01',
    )
    expect(warnings[0]).toContain('no Position row')
  })
})

describe('performanceHeldMismatchSummary', () => {
  it('returns the single line when only one mismatch', () => {
    const line = 'FUBO: ledger 16.6667 sh vs Position 10.0000 sh'
    expect(performanceHeldMismatchSummary([line])).toBe(line)
  })

  it('summarizes multiple symbols', () => {
    const warnings = [
      'FUBO: ledger 16.6667 sh vs Position 10.0000 sh',
      'PLTR: ledger 50.0000 sh but no Position row',
    ]
    expect(performanceHeldMismatchSummary(warnings)).toContain('2 symbols')
    expect(performanceHeldMismatchSummary(warnings)).toContain('Positions')
  })

  it('hasPerformanceHeldMismatchWarnings', () => {
    expect(hasPerformanceHeldMismatchWarnings([])).toBe(false)
    expect(hasPerformanceHeldMismatchWarnings(['x'])).toBe(true)
  })
})

describe('PerformanceHeldMismatchBanner', () => {
  it('renders summary and hides details until expanded', () => {
    const warnings = ['FUBO: ledger 16.6667 sh vs Position 10.0000 sh']
    const html = renderToStaticMarkup(
      createElement(PerformanceHeldMismatchBanner, { warnings }),
    )
    expect(html).toContain('data-testid="performance-held-mismatch-banner"')
    expect(html).toContain('Ledger vs Positions')
    expect(html).toContain('16.6667')
    expect(html).not.toContain('<ul')
  })
})