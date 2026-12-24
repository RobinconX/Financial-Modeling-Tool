import type { PortfolioSharedPositionsState, SavedPortfolio } from '../types'
import {
  applyPositionsStashToPortfolio,
  applySharedPositionsSlice,
  sharedPositionsFromPortfolio,
  extractPositionsStash,
} from './portfolioSharedPositions'

export type SwitchToSharedPositionsResult = {
  portfolios: SavedPortfolio[]
  sharedPositions: PortfolioSharedPositionsState
}

/** Stash every book; seed shared positions from the open portfolio. */
export function buildSwitchPositionsToShared(
  portfolios: SavedPortfolio[],
  openPortfolioId: string,
): SwitchToSharedPositionsResult | { error: string } {
  const open = portfolios.find((p) => p.id === openPortfolioId)
  if (!open) return { error: 'Open portfolio not found.' }
  const now = new Date().toISOString()
  const nextPortfolios = portfolios.map((p) => ({
    ...p,
    positionsStash: extractPositionsStash(p),
    updatedAt: now,
  }))
  return {
    portfolios: nextPortfolios,
    sharedPositions: sharedPositionsFromPortfolio(open),
  }
}

export type SwitchPositionsToPerPortfolioChoice = 'restore' | 'applyShared'

export function buildSwitchPositionsToPerPortfolio(
  portfolios: SavedPortfolio[],
  shared: PortfolioSharedPositionsState,
  choice: SwitchPositionsToPerPortfolioChoice,
): SavedPortfolio[] {
  const now = new Date().toISOString()
  return portfolios.map((p) => {
    let merged: SavedPortfolio
    if (choice === 'restore' && p.positionsStash) {
      merged = applyPositionsStashToPortfolio(p, p.positionsStash)
    } else if (choice === 'applyShared') {
      merged = applySharedPositionsSlice(p, shared)
    } else {
      merged = p
    }
    const { positionsStash: _drop, ...rest } = merged
    return { ...rest, positionsStash: null, updatedAt: now }
  })
}