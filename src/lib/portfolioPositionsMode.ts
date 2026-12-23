/** Whether portfolio positions are per book or one shared holdings list (actions stay per book). */

export const PORTFOLIO_POSITIONS_MODE_KEY = 'grok-lab.portfolio-positions-mode'

export type PortfolioPositionsMode = 'perPortfolio' | 'shared'

let memoryMode: PortfolioPositionsMode | null = null

export function parsePortfolioPositionsMode(raw: unknown): PortfolioPositionsMode | undefined {
  if (raw === 'perPortfolio' || raw === 'shared') return raw
  return undefined
}

export function getPortfolioPositionsMode(): PortfolioPositionsMode {
  try {
    const v = localStorage.getItem(PORTFOLIO_POSITIONS_MODE_KEY)
    if (v === 'perPortfolio' || v === 'shared') return v
  } catch {
    /* ignore */
  }
  return memoryMode ?? 'perPortfolio'
}

export function applyPortfolioPositionsModeSetting(mode: PortfolioPositionsMode): void {
  memoryMode = mode
  try {
    localStorage.setItem(PORTFOLIO_POSITIONS_MODE_KEY, mode)
  } catch {
    /* ignore */
  }
}