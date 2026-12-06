import type { PortfolioTrade, SavedPortfolio, SavedScenario } from '../types'
import { upsertTrade, removeTrade } from './portfolioTrades'
import type { PortfolioTradesState } from '../types'
import {
  applyTradeToPortfolio,
  revertTradeFromPortfolio,
  tradeFxRateForSave,
  type PortfolioTradeApplyError,
} from './portfolioTradePortfolioSync'

export type SavePortfolioTradeResult =
  | { ok: true; trades: PortfolioTradesState; portfolio: SavedPortfolio }
  | { ok: false; error: string; applyError?: PortfolioTradeApplyError }

export function priorTradeForId(
  state: PortfolioTradesState,
  tradeId: string,
): PortfolioTrade | null {
  return state.trades.find((t) => t.id === tradeId) ?? null
}

export function planPortfolioTradeSave(
  tradesState: PortfolioTradesState,
  portfolio: SavedPortfolio,
  scenarios: SavedScenario[],
  trade: PortfolioTrade,
  usdToChfLive: number | null,
  opts?: { holdingIdOverride?: string },
): SavePortfolioTradeResult {
  const prior = priorTradeForId(tradesState, trade.id)
  let workingPortfolio = portfolio

  if (prior?.applyToPortfolio) {
    const fxPrior = tradeFxRateForSave(prior.tradeDate, usdToChfLive)
    workingPortfolio = revertTradeFromPortfolio(
      workingPortfolio,
      prior,
      usdToChfLive,
      fxPrior,
    )
  }

  const wantsApply = trade.applyToPortfolio === true
  let outTrade: PortfolioTrade = {
    ...trade,
    applyToPortfolio: wantsApply,
    applyActionTrims: undefined,
  }

  if (wantsApply) {
    const fx = tradeFxRateForSave(outTrade.tradeDate, usdToChfLive)
    const applied = applyTradeToPortfolio(
      workingPortfolio,
      outTrade,
      scenarios,
      usdToChfLive,
      fx,
      opts?.holdingIdOverride,
    )
    if ('error' in applied) {
      return { ok: false, error: applied.error.message, applyError: applied.error }
    }
    workingPortfolio = applied.portfolio
    outTrade = applied.trade
  } else {
    outTrade = {
      ...outTrade,
      applyToPortfolio: false,
      applyActionTrims: undefined,
    }
  }

  const trades = upsertTrade(tradesState, outTrade)
  return { ok: true, trades, portfolio: workingPortfolio }
}

export function planPortfolioTradeDelete(
  tradesState: PortfolioTradesState,
  portfolio: SavedPortfolio,
  tradeId: string,
  usdToChfLive: number | null,
): { trades: PortfolioTradesState; portfolio: SavedPortfolio } | null {
  const prior = priorTradeForId(tradesState, tradeId)
  if (!prior) return null
  let workingPortfolio = portfolio
  if (prior.applyToPortfolio) {
    const fxPrior = tradeFxRateForSave(prior.tradeDate, usdToChfLive)
    workingPortfolio = revertTradeFromPortfolio(
      workingPortfolio,
      prior,
      usdToChfLive,
      fxPrior,
    )
  }
  const trades = removeTrade(tradesState, tradeId)
  return { trades, portfolio: workingPortfolio }
}