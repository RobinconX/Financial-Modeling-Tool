import type { PortfolioSharedPositionsState } from '../types'
import {
  emptyPortfolioSharedPositions,
  normalizePortfolioSharedPositions,
} from './portfolioSharedPositions'

export const PORTFOLIO_SHARED_POSITIONS_KEY = 'grok-lab.portfolioSharedPositions.v1'

export function loadPortfolioSharedPositions(): PortfolioSharedPositionsState {
  try {
    const raw = localStorage.getItem(PORTFOLIO_SHARED_POSITIONS_KEY)
    if (!raw) return emptyPortfolioSharedPositions()
    return normalizePortfolioSharedPositions(JSON.parse(raw))
  } catch {
    return emptyPortfolioSharedPositions()
  }
}

export function savePortfolioSharedPositions(
  state: PortfolioSharedPositionsState,
): { ok: true } | { ok: false; error: string } {
  try {
    const payload = normalizePortfolioSharedPositions(state)
    localStorage.setItem(PORTFOLIO_SHARED_POSITIONS_KEY, JSON.stringify(payload))
    return { ok: true }
  } catch (e) {
    return { ok: false, error: e instanceof Error ? e.message : 'Failed to save shared positions' }
  }
}