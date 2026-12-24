import { useCallback, useEffect, useRef, useState } from 'react'
import type {
  PortfolioHolding,
  PortfolioHoldingSort,
  PortfolioSharedPositionsState,
} from '../types'
import { sharedPositionsFromPortfolioPatch } from '../lib/portfolioSharedPositions'
import {
  loadPortfolioSharedPositions,
  PORTFOLIO_SHARED_POSITIONS_KEY,
  savePortfolioSharedPositions,
} from '../lib/portfolioSharedPositionsStorage'

export function usePortfolioSharedPositions() {
  const [state, setState] = useState<PortfolioSharedPositionsState>(() =>
    loadPortfolioSharedPositions(),
  )
  const [error, setError] = useState<string | null>(null)
  const stateRef = useRef(state)
  stateRef.current = state

  const persist = useCallback((next: PortfolioSharedPositionsState) => {
    const result = savePortfolioSharedPositions(next)
    if (!result.ok) {
      setError(result.error)
      return false
    }
    setError(null)
    stateRef.current = next
    setState(next)
    return true
  }, [])

  useEffect(() => {
    function onStorage(e: StorageEvent) {
      if (e.key !== PORTFOLIO_SHARED_POSITIONS_KEY) return
      const loaded = loadPortfolioSharedPositions()
      stateRef.current = loaded
      setState(loaded)
    }
    window.addEventListener('storage', onStorage)
    return () => window.removeEventListener('storage', onStorage)
  }, [])

  const replace = useCallback((next: PortfolioSharedPositionsState) => persist(next), [persist])

  const updateFromPortfolioPatch = useCallback(
    (patch: { holdings?: PortfolioHolding[]; holdingSort?: PortfolioHoldingSort | null }) => {
      return persist(sharedPositionsFromPortfolioPatch(stateRef.current, patch))
    },
    [persist],
  )

  return { sharedPositions: state, error, replace, updateFromPortfolioPatch }
}