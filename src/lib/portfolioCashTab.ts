import type { DisplayCurrency, SavedPortfolio, SavedScenario } from '../types'
import { toDisplay } from './fx'
import { cashAtYear, openingCashDisplay } from './portfolio'

/** Same number as Cash tab summary “Current cash:” and the opening row (not Cash after year). */
export function cashTabCurrentCashDisplay(
  portfolio: SavedPortfolio,
  displayCurrency: DisplayCurrency,
  usdToChf: number | null,
): number {
  return openingCashDisplay(portfolio, displayCurrency, usdToChf)
}

/** Short Activity note — Cash tab opening vs Value chart settlement cash (plain text for UI). */
export const ACTIVITY_CASH_TAB_VS_VALUE_NOTE =
  'Two cash figures on purpose. Current cash (Cash tab) is the opening row (same as the Cash tab). Settlement cash (Value chart) is wires plus trade buy/sell flows through today—the cash inside Value on each day. Log a wire on the Trade log when opening cash should move Value on a date.'

export const CASH_TAB_SOURCE_LABEL =
  'Cash tab — `cashAtYear` (deposits + buy/sell actions on Positions)'

export const CASH_TAB_YEAR_RESOLUTION_NOTE =
  'The Cash tab is modeled by calendar year only (no daily history). Peak/reconciliation use the Cash tab balance for the date’s year through that year’s planned flows.'

/** Cash tab balance for a calendar year (USD book), after `resolvePortfolioCash` when shared. */
export function cashTabBalanceUsdAtYear(
  portfolio: SavedPortfolio,
  scenarios: SavedScenario[],
  year: number,
  currentYear = new Date().getFullYear(),
): number {
  return cashAtYear(portfolio, year, scenarios, currentYear)
}

export function cashTabBalanceDisplayAtYear(
  portfolio: SavedPortfolio,
  scenarios: SavedScenario[],
  year: number,
  displayCurrency: DisplayCurrency,
  usdToChf: number | null,
  currentYear = new Date().getFullYear(),
): number {
  return toDisplay(
    cashTabBalanceUsdAtYear(portfolio, scenarios, year, currentYear),
    displayCurrency,
    usdToChf,
  )
}

export function cashTabBalanceDisplayAsOf(
  portfolio: SavedPortfolio,
  scenarios: SavedScenario[],
  isoDate: string,
  displayCurrency: DisplayCurrency,
  usdToChf: number | null,
  currentYear = new Date().getFullYear(),
): {
  amount: number
  calendarYear: number
  sourceLabel: string
  resolutionNote: string
} {
  const calendarYear = Math.floor(Number(isoDate.slice(0, 4)))
  const year = Number.isFinite(calendarYear) ? calendarYear : currentYear
  return {
    amount: cashTabBalanceDisplayAtYear(
      portfolio,
      scenarios,
      year,
      displayCurrency,
      usdToChf,
      currentYear,
    ),
    calendarYear: year,
    sourceLabel: CASH_TAB_SOURCE_LABEL,
    resolutionNote: CASH_TAB_YEAR_RESOLUTION_NOTE,
  }
}