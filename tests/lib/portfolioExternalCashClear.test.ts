import { describe, expect, it } from 'vitest'
import { clearWiresForPortfolio } from '../../src/lib/portfolioExternalCash'

const BOOK = '11111111-1111-4111-8111-111111111111'
const OTHER = '22222222-2222-4222-8222-222222222222'

describe('clearWiresForPortfolio', () => {
  it('removes wires on the target book only', () => {
    const state = {
      version: 1 as const,
      flows: [
        {
          id: 'w1',
          portfolioId: BOOK,
          flowDate: '2024-01-02',
          amount: 100,
          direction: 'deposit' as const,
          currency: 'USD' as const,
        },
        {
          id: 'w2',
          portfolioId: OTHER,
          flowDate: '2024-01-02',
          amount: 50,
          direction: 'deposit' as const,
          currency: 'USD' as const,
        },
      ],
    }
    const next = clearWiresForPortfolio(state, BOOK)
    expect(next.flows).toHaveLength(1)
    expect(next.flows[0]!.portfolioId).toBe(OTHER)
  })
})