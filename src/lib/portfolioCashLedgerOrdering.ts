/** Ledger ordering for Portfolio Chart cash hover (liquidity path). */

export const PORTFOLIO_CASH_LEDGER_ORDERING_KEY = 'grok-lab.portfolio-cash-ledger-ordering'

export type CashLedgerOrderingMode = 'optimistic' | 'pessimistic' | 'stated'

let memoryOrdering: CashLedgerOrderingMode | null = null

export function parseCashLedgerOrdering(raw: unknown): CashLedgerOrderingMode | undefined {
  if (raw === 'optimistic' || raw === 'pessimistic' || raw === 'stated') return raw
  return undefined
}

export function getCashLedgerOrdering(): CashLedgerOrderingMode {
  try {
    const v = localStorage.getItem(PORTFOLIO_CASH_LEDGER_ORDERING_KEY)
    if (v === 'optimistic' || v === 'pessimistic' || v === 'stated') return v
  } catch {
    /* ignore */
  }
  return memoryOrdering ?? 'optimistic'
}

export function setCashLedgerOrdering(mode: CashLedgerOrderingMode): void {
  memoryOrdering = mode
  try {
    localStorage.setItem(PORTFOLIO_CASH_LEDGER_ORDERING_KEY, mode)
  } catch {
    /* ignore */
  }
}