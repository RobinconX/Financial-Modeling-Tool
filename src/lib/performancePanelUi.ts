export type PerformanceOptionsUiState = {
  optionsPnlOpen: boolean
  optionsByUnderlyingOpen: boolean
}

export const performanceOptionsUiKey = (portfolioId: string) =>
  `grok-lab.portfolio-performance-options.${portfolioId}`

export function loadPerformanceOptionsUi(
  portfolioId: string,
): PerformanceOptionsUiState {
  try {
    const raw = localStorage.getItem(performanceOptionsUiKey(portfolioId))
    if (!raw) return { optionsPnlOpen: false, optionsByUnderlyingOpen: false }
    const parsed = JSON.parse(raw) as Partial<PerformanceOptionsUiState>
    return {
      optionsPnlOpen: parsed.optionsPnlOpen === true,
      optionsByUnderlyingOpen: parsed.optionsByUnderlyingOpen === true,
    }
  } catch {
    return { optionsPnlOpen: false, optionsByUnderlyingOpen: false }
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