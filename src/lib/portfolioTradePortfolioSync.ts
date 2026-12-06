import type {
  DisplayCurrency,
  PortfolioAction,
  PortfolioActionType,
  PortfolioDeposit,
  PortfolioTrade,
  PortfolioTradeActionTrim,
  SavedPortfolio,
  SavedScenario,
} from '../types'
import { equityHoldingsForTradeSymbol } from './portfolioTrades'
import { tradeInstrument } from './portfolioTradeLedger'
import { openingDeposit, newOpeningDeposit } from './portfolio'
import {
  tradeBuyContribution,
  tradeSellProceeds,
} from './portfolioReturnMetrics'
import type { PerfDisplayContext } from './portfolioTradeFx'
import { resolveUsdToChfForTradeDateSync } from './historicalFx'
import { readFxDailyCache } from './historicalFxStorage'

export type PortfolioTradeApplyErrorCode =
  | 'options_not_supported'
  | 'not_equity_trade'
  | 'no_holding'
  | 'ambiguous_holding'
  | 'oversell'
  | 'missing_holding_row'

export type PortfolioTradeApplyError = {
  code: PortfolioTradeApplyErrorCode
  message: string
}

function tradeCalendarYear(tradeDate: string): number {
  const y = Number(tradeDate.slice(0, 4))
  return Number.isFinite(y) ? y : new Date().getFullYear()
}

function perfCtxForOpeningCash(
  trade: PortfolioTrade,
  usdToChfLive: number | null,
  usdToChfOnTradeDate: number | null,
): PerfDisplayContext {
  return {
    displayCurrency: 'USD',
    usdToChf: usdToChfLive,
    quoteCurrencyBySymbol: {},
    usdToChfByTradeDate:
      usdToChfOnTradeDate != null
        ? { [trade.tradeDate]: usdToChfOnTradeDate }
        : undefined,
  }
}

/** Net opening cash change in USD book (positive = cash increases). */
export function tradeOpeningCashDeltaUsd(
  trade: PortfolioTrade,
  usdToChfLive: number | null,
  usdToChfOnTradeDate: number | null,
): number {
  const ctx = perfCtxForOpeningCash(trade, usdToChfLive, usdToChfOnTradeDate)
  const buy = tradeBuyContribution(trade, ctx)
  const sell = tradeSellProceeds(trade, ctx)
  return sell - buy
}

function usdDeltaToOpeningNominal(
  deltaUsd: number,
  openingCur: DisplayCurrency,
  usdToChfOnTradeDate: number | null,
  usdToChfLive: number | null,
): number {
  if (openingCur === 'USD') return deltaUsd
  const rate = usdToChfOnTradeDate ?? usdToChfLive
  if (rate != null && rate > 0) return deltaUsd * rate
  return deltaUsd * (usdToChfLive ?? 1)
}

export function resolveEquityHoldingForApply(
  portfolio: SavedPortfolio,
  scenarios: SavedScenario[],
  trade: PortfolioTrade,
): { holdingId: string } | { error: PortfolioTradeApplyError } {
  if (tradeInstrument(trade) === 'option') {
    return {
      error: {
        code: 'options_not_supported',
        message: 'Apply to portfolio supports equity trades only.',
      },
    }
  }
  if (trade.event && trade.event !== 'trade') {
    return {
      error: {
        code: 'not_equity_trade',
        message: 'Only standard equity buy/sell rows can update the portfolio.',
      },
    }
  }
  if (trade.holdingId) {
    const h = portfolio.holdings.find((x) => x.id === trade.holdingId && !x.option)
    if (!h) {
      return {
        error: {
          code: 'missing_holding_row',
          message: 'Linked position row is missing.',
        },
      }
    }
    return { holdingId: h.id }
  }
  const sym = trade.symbol.trim().toUpperCase()
  const matches = equityHoldingsForTradeSymbol(portfolio, scenarios, sym)
  if (matches.length === 0) {
    return {
      error: {
        code: 'no_holding',
        message: `No equity position for ${sym}. Add a row on Positions first.`,
      },
    }
  }
  if (matches.length > 1) {
    return {
      error: {
        code: 'ambiguous_holding',
        message: `Several positions match ${sym}. Choose which row to update.`,
      },
    }
  }
  return { holdingId: matches[0]!.id }
}

function adjustOpeningDepositAmount(
  deposits: PortfolioDeposit[],
  deltaNominal: number,
): PortfolioDeposit[] {
  let opening = deposits.find((d) => d.isOpening)
  let list = [...deposits]
  if (!opening) {
    opening = newOpeningDeposit(0)
    list = [opening, ...list]
  }
  const cur = opening.currency === 'CHF' ? 'CHF' : 'USD'
  const nextAmount = opening.amount + deltaNominal
  return list.map((d) =>
    d.id === opening!.id
      ? { ...d, isOpening: true, amount: nextAmount, currency: cur }
      : { ...d, isOpening: d.isOpening === true },
  )
}

export function trimIntendedActionsForTrade(
  portfolio: SavedPortfolio,
  holdingId: string,
  side: PortfolioActionType,
  tradeYear: number,
  sharesToTrim: number,
): { portfolio: SavedPortfolio; trims: PortfolioTradeActionTrim[] } {
  if (!(sharesToTrim > 0)) {
    return { portfolio, trims: [] }
  }
  let remaining = sharesToTrim
  const trims: PortfolioTradeActionTrim[] = []
  const all = portfolio.actions ?? []
  const isMatch = (a: PortfolioAction) =>
    a.holdingId === holdingId &&
    a.type === side &&
    a.year === tradeYear &&
    a.shares > 0

  const matched = all.filter(isMatch).sort((a, b) => a.id.localeCompare(b.id))
  const rest = all.filter((a) => !isMatch(a))
  const updated: PortfolioAction[] = []

  for (const a of matched) {
    if (remaining <= 1e-9) {
      updated.push(a)
      continue
    }
    const take = Math.min(a.shares, remaining)
    trims.push({
      actionId: a.id,
      holdingId: a.holdingId,
      type: a.type,
      year: a.year,
      sharesTrimmed: take,
    })
    remaining -= take
    const left = a.shares - take
    if (left > 1e-9) updated.push({ ...a, shares: left })
  }

  return {
    portfolio: { ...portfolio, actions: [...rest, ...updated] },
    trims,
  }
}

export function restoreActionTrims(
  portfolio: SavedPortfolio,
  trims: readonly PortfolioTradeActionTrim[],
): SavedPortfolio {
  if (!trims.length) return portfolio
  let actions = [...(portfolio.actions ?? [])]
  for (const t of trims) {
    const existing = actions.find((a) => a.id === t.actionId)
    if (existing) {
      actions = actions.map((a) =>
        a.id === t.actionId ? { ...a, shares: a.shares + t.sharesTrimmed } : a,
      )
    } else {
      actions.push({
        id: t.actionId,
        holdingId: t.holdingId,
        type: t.type,
        year: t.year,
        shares: t.sharesTrimmed,
      })
    }
  }
  return { ...portfolio, actions }
}

export function applyTradeToPortfolio(
  portfolio: SavedPortfolio,
  trade: PortfolioTrade,
  scenarios: SavedScenario[],
  usdToChfLive: number | null,
  usdToChfOnTradeDate: number | null,
  holdingIdOverride?: string,
): { portfolio: SavedPortfolio; trade: PortfolioTrade } | { error: PortfolioTradeApplyError } {
  const resolved =
    holdingIdOverride != null
      ? { holdingId: holdingIdOverride }
      : resolveEquityHoldingForApply(portfolio, scenarios, trade)
  if ('error' in resolved) return { error: resolved.error }

  const holdingId = resolved.holdingId
  const holding = portfolio.holdings.find((h) => h.id === holdingId)
  if (!holding) {
    return {
      error: {
        code: 'missing_holding_row',
        message: 'Position row not found.',
      },
    }
  }

  if (trade.side === 'sell' && trade.shares > holding.sharesHeld + 1e-9) {
    return {
      error: {
        code: 'oversell',
        message: `Cannot sell ${trade.shares} shares — only ${holding.sharesHeld} held on this row.`,
      },
    }
  }

  const deltaUsd = tradeOpeningCashDeltaUsd(trade, usdToChfLive, usdToChfOnTradeDate)
  const opening = openingDeposit(portfolio) ?? newOpeningDeposit(0)
  const openingCur: DisplayCurrency = opening.currency === 'CHF' ? 'CHF' : 'USD'
  const deltaNominal = usdDeltaToOpeningNominal(
    deltaUsd,
    openingCur,
    usdToChfOnTradeDate,
    usdToChfLive,
  )

  const shareDelta = trade.side === 'buy' ? trade.shares : -trade.shares
  const holdings = portfolio.holdings.map((h) =>
    h.id === holdingId
      ? { ...h, sharesHeld: Math.max(0, h.sharesHeld + shareDelta) }
      : h,
  )
  const deposits = adjustOpeningDepositAmount(portfolio.deposits ?? [], deltaNominal)
  const tradeYear = tradeCalendarYear(trade.tradeDate)
  const trimmed = trimIntendedActionsForTrade(
    { ...portfolio, holdings, deposits },
    holdingId,
    trade.side,
    tradeYear,
    trade.shares,
  )

  return {
    portfolio: trimmed.portfolio,
    trade: {
      ...trade,
      holdingId,
      applyToPortfolio: true,
      applyActionTrims: trimmed.trims.length > 0 ? trimmed.trims : undefined,
    },
  }
}

export function revertTradeFromPortfolio(
  portfolio: SavedPortfolio,
  trade: PortfolioTrade,
  usdToChfLive: number | null,
  usdToChfOnTradeDate: number | null,
): SavedPortfolio {
  if (!trade.applyToPortfolio) return portfolio
  let next = portfolio

  if (trade.applyActionTrims?.length) {
    next = restoreActionTrims(next, trade.applyActionTrims)
  }

  const holdingId = trade.holdingId
  if (holdingId) {
    const shareDelta = trade.side === 'buy' ? trade.shares : -trade.shares
    next = {
      ...next,
      holdings: next.holdings.map((h) =>
        h.id === holdingId
          ? { ...h, sharesHeld: Math.max(0, h.sharesHeld - shareDelta) }
          : h,
      ),
    }
  }

  const deltaUsd = tradeOpeningCashDeltaUsd(trade, usdToChfLive, usdToChfOnTradeDate)
  const opening = openingDeposit(next) ?? newOpeningDeposit(0)
  const openingCur: DisplayCurrency = opening.currency === 'CHF' ? 'CHF' : 'USD'
  const deltaNominal = usdDeltaToOpeningNominal(
    deltaUsd,
    openingCur,
    usdToChfOnTradeDate,
    usdToChfLive,
  )
  next = {
    ...next,
    deposits: adjustOpeningDepositAmount(next.deposits ?? [], -deltaNominal),
  }
  return next
}

export function tradeFxRateForSave(
  tradeDate: string,
  usdToChfLive: number | null,
): number | null {
  const cache = readFxDailyCache()
  return resolveUsdToChfForTradeDateSync(tradeDate, cache, usdToChfLive).rate
}