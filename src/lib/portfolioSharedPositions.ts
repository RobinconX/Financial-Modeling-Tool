import type {
  PortfolioHolding,
  PortfolioHoldingSort,
  PortfolioPositionsStash,
  PortfolioSharedPositionsState,
  SavedPortfolio,
} from '../types'
import { applyPortfolioValuesToTarget } from './portfolio'
import type { PortfolioPositionsMode } from './portfolioPositionsMode'

function isRecord(v: unknown): v is Record<string, unknown> {
  return typeof v === 'object' && v !== null
}

export function cloneHolding(h: PortfolioHolding): PortfolioHolding {
  return {
    id: h.id,
    symbol: h.symbol,
    label: h.label ?? null,
    sharesHeld: h.sharesHeld,
    scenarioId: h.manualOnly ? null : h.scenarioId,
    basis: h.basis,
    yearOverrides: (h.yearOverrides ?? []).map((o) => ({
      year: o.year,
      valueDollars: o.valueDollars,
    })),
    manualCurrentPrice: h.manualCurrentPrice,
    manualOnly: h.manualOnly === true,
    option: h.option ? { ...h.option } : undefined,
  }
}

export function cloneHoldingsList(holdings: PortfolioHolding[]): PortfolioHolding[] {
  return (holdings ?? []).map(cloneHolding)
}

function parseHoldingSort(raw: unknown): PortfolioHoldingSort | undefined {
  if (raw === 'manual' || raw === 'symbol' || raw === 'value') return raw
  return undefined
}

function normalizeHoldings(raw: unknown): PortfolioHolding[] {
  if (!Array.isArray(raw)) return []
  const out: PortfolioHolding[] = []
  for (const item of raw) {
    if (!isRecord(item)) continue
    const id = typeof item.id === 'string' ? item.id : crypto.randomUUID()
    const symbol =
      typeof item.symbol === 'string'
        ? item.symbol.trim().toUpperCase().slice(0, 24)
        : 'MANUAL'
    const sharesHeld = Number(item.sharesHeld)
    const manualOnly = item.manualOnly === true
    const row: PortfolioHolding = {
      id,
      symbol,
      label: typeof item.label === 'string' ? item.label : null,
      sharesHeld: Number.isFinite(sharesHeld) ? sharesHeld : 0,
      scenarioId:
        manualOnly || typeof item.scenarioId !== 'string' ? null : item.scenarioId,
      basis:
        item.basis === 'ps' ||
        item.basis === 'pfcf' ||
        item.basis === 'pe' ||
        item.basis === 'easy'
          ? item.basis
          : 'easy',
      yearOverrides: [],
      manualCurrentPrice:
        item.manualCurrentPrice != null && Number.isFinite(Number(item.manualCurrentPrice))
          ? Number(item.manualCurrentPrice)
          : null,
      manualOnly,
    }
    if (Array.isArray(item.yearOverrides)) {
      for (const o of item.yearOverrides) {
        if (!isRecord(o)) continue
        const year = Math.floor(Number(o.year))
        const valueDollars = Number(o.valueDollars)
        if (!Number.isFinite(year) || !Number.isFinite(valueDollars)) continue
        row.yearOverrides.push({ year, valueDollars })
      }
    }
    if (isRecord(item.option)) {
      const opt = item.option
      const underlying =
        typeof opt.underlying === 'string' ? opt.underlying.trim().toUpperCase() : ''
      const expiration = typeof opt.expiration === 'string' ? opt.expiration : ''
      const right = opt.right === 'P' ? 'P' : 'C'
      const strike = Number(opt.strike)
      const occSymbol = typeof opt.occSymbol === 'string' ? opt.occSymbol : ''
      if (underlying && expiration && Number.isFinite(strike) && occSymbol) {
        row.option = {
          underlying,
          expiration,
          right,
          strike,
          multiplier: Number(opt.multiplier) > 0 ? Number(opt.multiplier) : 100,
          occSymbol,
        }
        row.manualOnly = true
        row.scenarioId = null
      }
    }
    out.push(row)
  }
  return out
}

export function emptyPortfolioSharedPositions(): PortfolioSharedPositionsState {
  return { version: 1, holdings: [] }
}

export function normalizePortfolioSharedPositions(raw: unknown): PortfolioSharedPositionsState {
  if (!isRecord(raw)) return emptyPortfolioSharedPositions()
  const holdings = normalizeHoldings(raw.holdings)
  const holdingSort = parseHoldingSort(raw.holdingSort)
  return {
    version: 1,
    holdings,
    ...(holdingSort ? { holdingSort } : {}),
  }
}

export function normalizePortfolioPositionsStash(raw: unknown): PortfolioPositionsStash | null {
  if (!isRecord(raw)) return null
  const holdings = normalizeHoldings(raw.holdings)
  const holdingSort = parseHoldingSort(raw.holdingSort)
  if (holdings.length === 0 && !holdingSort) return null
  return {
    holdings,
    ...(holdingSort ? { holdingSort } : {}),
  }
}

/** Snapshot of a portfolio’s Positions tab (for stash / seed). */
export function extractPositionsStash(portfolio: SavedPortfolio): PortfolioPositionsStash {
  return {
    holdings: cloneHoldingsList(portfolio.holdings ?? []),
    ...(portfolio.holdingSort ? { holdingSort: portfolio.holdingSort } : {}),
  }
}

export function sharedPositionsFromPortfolio(
  portfolio: SavedPortfolio,
): PortfolioSharedPositionsState {
  const slice = extractPositionsStash(portfolio)
  return {
    version: 1,
    holdings: slice.holdings.map(cloneHolding),
    ...(slice.holdingSort ? { holdingSort: slice.holdingSort } : {}),
  }
}

function syntheticSourceFromShared(shared: PortfolioSharedPositionsState): SavedPortfolio {
  return {
    id: '__shared_positions__',
    name: '__shared__',
    currentCash: 0,
    deposits: [],
    actions: [],
    holdings: cloneHoldingsList(shared.holdings),
    ...(shared.holdingSort ? { holdingSort: shared.holdingSort } : {}),
    createdAt: '',
    updatedAt: '',
  }
}

export function applyPositionsStashToPortfolio(
  portfolio: SavedPortfolio,
  stash: PortfolioPositionsStash,
): SavedPortfolio {
  return {
    ...portfolio,
    holdings: cloneHoldingsList(stash.holdings),
    ...(stash.holdingSort ? { holdingSort: stash.holdingSort } : {}),
  }
}

/** Copy shared holdings onto target; planned actions unchanged (remapped by symbol). */
export function applySharedPositionsSlice(
  portfolio: SavedPortfolio,
  shared: PortfolioSharedPositionsState,
): SavedPortfolio {
  const source = syntheticSourceFromShared(shared)
  let next = applyPortfolioValuesToTarget(source, portfolio, { holdings: true, actions: false })
  if (shared.holdingSort) {
    next = { ...next, holdingSort: shared.holdingSort }
  }
  return next
}

export function resolvePortfolioPositions(
  portfolio: SavedPortfolio,
  mode: PortfolioPositionsMode,
  shared: PortfolioSharedPositionsState | null | undefined,
): SavedPortfolio {
  if (mode !== 'shared' || !shared) return portfolio
  return applySharedPositionsSlice(portfolio, shared)
}

export function resolvePortfoliosPositions(
  portfolios: SavedPortfolio[],
  mode: PortfolioPositionsMode,
  shared: PortfolioSharedPositionsState | null | undefined,
): SavedPortfolio[] {
  if (mode !== 'shared' || !shared) return portfolios
  return portfolios.map((p) => resolvePortfolioPositions(p, mode, shared))
}

export function sharedPositionsFromPortfolioPatch(
  shared: PortfolioSharedPositionsState,
  patch: { holdings?: PortfolioHolding[]; holdingSort?: PortfolioHoldingSort | null },
): PortfolioSharedPositionsState {
  const next: PortfolioSharedPositionsState = {
    version: 1,
    holdings:
      patch.holdings !== undefined
        ? cloneHoldingsList(patch.holdings)
        : cloneHoldingsList(shared.holdings),
  }
  if (patch.holdingSort !== undefined) {
    if (patch.holdingSort) next.holdingSort = patch.holdingSort
  } else if (shared.holdingSort) {
    next.holdingSort = shared.holdingSort
  }
  return next
}