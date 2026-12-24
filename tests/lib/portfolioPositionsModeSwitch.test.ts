import { describe, expect, it } from 'vitest'
import {
  buildSwitchPositionsToPerPortfolio,
  buildSwitchPositionsToShared,
} from '../../src/lib/portfolioPositionsModeSwitch'
import { newHolding, newPortfolio } from '../../src/lib/portfolio'
import { sharedPositionsFromPortfolio } from '../../src/lib/portfolioSharedPositions'

describe('portfolioPositionsModeSwitch', () => {
  it('stashes all books and seeds shared positions from the chosen portfolio', () => {
    const open = newPortfolio('Open book')
    const other = newPortfolio('Other')
    open.holdings = [{ ...newHolding('AAA'), id: 'h1', sharesHeld: 10 }]
    other.holdings = [{ ...newHolding('BBB'), id: 'h2', sharesHeld: 5 }]
    open.holdingSort = 'symbol'
    const built = buildSwitchPositionsToShared([open, other], open.id)
    expect('error' in built).toBe(false)
    if ('error' in built) return
    expect(built.sharedPositions.holdings.find((h) => h.symbol === 'AAA')?.sharesHeld).toBe(10)
    expect(built.sharedPositions.holdingSort).toBe('symbol')
    expect(built.portfolios[0]!.positionsStash?.holdings.find((h) => h.symbol === 'AAA')).toBeTruthy()
    expect(built.portfolios[1]!.positionsStash?.holdings.find((h) => h.symbol === 'BBB')).toBeTruthy()
  })

  it('restore vs applyShared when switching back', () => {
    const a = newPortfolio('A')
    const b = newPortfolio('B')
    a.holdings = [{ ...newHolding('AAA'), id: 'a1', sharesHeld: 1 }]
    b.holdings = [{ ...newHolding('BBB'), id: 'b1', sharesHeld: 2 }]
    const shared = sharedPositionsFromPortfolio(a)
    shared.holdings = [{ ...newHolding('ZZZ'), id: 's1', sharesHeld: 99 }]
    const stashed = buildSwitchPositionsToShared([a, b], a.id)
    if ('error' in stashed) throw new Error(stashed.error)
    const restored = buildSwitchPositionsToPerPortfolio(stashed.portfolios, shared, 'restore')
    expect(restored[0]!.holdings.find((h) => h.symbol === 'AAA')?.sharesHeld).toBe(1)
    expect(restored[1]!.holdings.find((h) => h.symbol === 'BBB')?.sharesHeld).toBe(2)
    expect(restored[0]!.positionsStash).toBeNull()

    const stashed2 = buildSwitchPositionsToShared([a, b], a.id)
    if ('error' in stashed2) throw new Error(stashed2.error)
    const applied = buildSwitchPositionsToPerPortfolio(stashed2.portfolios, shared, 'applyShared')
    expect(applied[0]!.holdings.find((h) => h.symbol === 'ZZZ')?.sharesHeld).toBe(99)
    expect(applied[1]!.holdings.find((h) => h.symbol === 'ZZZ')?.sharesHeld).toBe(99)
    expect(applied[0]!.actions).toEqual([])
  })
})