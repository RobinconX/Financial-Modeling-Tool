import { useEffect, useState } from 'react'
import type { CashflowKind } from '../../types'
import type { CashflowTableSort, SortKey } from '../../lib/incomeCost'
import {
  loadCashflowTableSort,
  saveCashflowTableSort,
} from '../../lib/incomeCostStorage'

export function usePersistedCashflowTableSort(kind: CashflowKind): [
  CashflowTableSort,
  (next: CashflowTableSort | ((prev: CashflowTableSort) => CashflowTableSort)) => void,
] {
  const [sort, setSort] = useState(() => loadCashflowTableSort(kind))

  useEffect(() => {
    saveCashflowTableSort(kind, sort)
  }, [kind, sort])

  return [sort, setSort]
}

export function toggleCashflowTableSort(
  prev: CashflowTableSort,
  key: SortKey,
): CashflowTableSort {
  if (prev.key === key) {
    return { key, dir: prev.dir === 'asc' ? 'desc' : 'asc' }
  }
  return { key, dir: key === 'name' ? 'asc' : 'desc' }
}