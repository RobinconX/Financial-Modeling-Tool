export type TradeLogKindFilter = 'all' | 'equities' | 'options' | 'wires'

export type PerformanceOptionsUiState = {
  optionsPnlOpen: boolean
  optionsByUnderlyingOpen: boolean
  tradeLogKindFilter: TradeLogKindFilter
}

export const performanceOptionsUiKey = (portfolioId: string) =>
  `grok-lab.portfolio-performance-options.${portfolioId}`

const DEFAULT_FILTER: TradeLogKindFilter = 'all'

function isTradeLogKindFilter(v: unknown): v is TradeLogKindFilter {
  return v === 'all' || v === 'equities' || v === 'options' || v === 'wires'
}

export function loadPerformanceOptionsUi(
  portfolioId: string,
): PerformanceOptionsUiState {
  try {
    const raw = localStorage.getItem(performanceOptionsUiKey(portfolioId))
    if (!raw) {
      return {
        optionsPnlOpen: false,
        optionsByUnderlyingOpen: false,
        tradeLogKindFilter: DEFAULT_FILTER,
      }
    }
    const parsed = JSON.parse(raw) as Partial<PerformanceOptionsUiState>
    return {
      optionsPnlOpen: parsed.optionsPnlOpen === true,
      optionsByUnderlyingOpen: parsed.optionsByUnderlyingOpen === true,
      tradeLogKindFilter: isTradeLogKindFilter(parsed.tradeLogKindFilter)
        ? parsed.tradeLogKindFilter
        : DEFAULT_FILTER,
    }
  } catch {
    return {
      optionsPnlOpen: false,
      optionsByUnderlyingOpen: false,
      tradeLogKindFilter: DEFAULT_FILTER,
    }
  }
}

export function savePerformanceOptionsUi(
  portfolioId: string,
  state: PerformanceOptionsUiState,
): void {
  try {
    localStorage.setItem(performanceOptionsUiKey(portfolioId), JSON.stringify(state))
  } catch {
    /* ignore */
  }
}