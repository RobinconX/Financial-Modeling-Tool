import { describe, expect, it } from 'vitest'
import {
  applyTradeToPortfolio,
  revertTradeFromPortfolio,
  trimIntendedActionsForTrade,
} from '../../src/lib/portfolioTradePortfolioSync'
import {
  planPortfolioTradeDelete,
  planPortfolioTradeSave,
} from '../../src/lib/portfolioTradeOrchestration'
import { newOpeningDeposit, newPortfolio } from '../../src/lib/portfolio'
import type { PortfolioAction, PortfolioTrade } from '../../src/types'
import { emptyPortfolioTrades } from '../../src/lib/portfolioTrades'

function equityTrade(
  partial: Partial<PortfolioTrade> & Pick<PortfolioTrade, 'side' | 'shares' | 'price'>,
): PortfolioTrade {
  return {
    id: partial.id ?? 't1',
    portfolioId: partial.portfolioId ?? 'p1',
    symbol: partial.symbol ?? 'AAPL',
    side: partial.side,
    tradeDate: partial.tradeDate ?? '2026-06-15',
    shares: partial.shares,
    price: partial.price,
    currency: 'USD',
    fees: 0,
    instrument: 'equity',
    event: 'trade',
    holdingId: partial.holdingId,
    applyToPortfolio: partial.applyToPortfolio,
    applyActionTrims: partial.applyActionTrims,
  }
}

describe('portfolioTradePortfolioSync', () => {
  it('apply buy updates shares, opening cash, and trims planned buy', () => {
    const portfolio = newPortfolio()
    portfolio.id = 'p1'
    portfolio.deposits = [newOpeningDeposit(50_000)]
    portfolio.holdings = [
      {
        id: 'h1',
        symbol: 'AAPL',
        sharesHeld: 10,
        scenarioId: null,
        basis: 'easy',
        yearOverrides: [],
        manualCurrentPrice: null,
      },
    ]
    const action: PortfolioAction = {
      id: 'a1',
      type: 'buy',
      holdingId: 'h1',
      year: 2026,
      shares: 5,
    }
    portfolio.actions = [action]

    const trade = equityTrade({
      side: 'buy',
      shares: 5,
      price: 100,
      holdingId: 'h1',
    })
    const applied = applyTradeToPortfolio(
      portfolio,
      trade,
      [],
      null,
      null,
    )
    expect('error' in applied).toBe(false)
    if ('error' in applied) return
    expect(applied.portfolio.holdings[0]!.sharesHeld).toBe(15)
    expect(applied.portfolio.deposits[0]!.amount).toBe(49_500)
    expect(applied.portfolio.actions).toHaveLength(0)
    expect(applied.trade.applyActionTrims).toEqual([
      expect.objectContaining({ actionId: 'a1', sharesTrimmed: 5 }),
    ])
  })

  it('blocks oversell', () => {
    const portfolio = newPortfolio()
    portfolio.id = 'p1'
    portfolio.holdings = [
      {
        id: 'h1',
        symbol: 'AAPL',
        sharesHeld: 2,
        scenarioId: null,
        basis: 'easy',
        yearOverrides: [],
        manualCurrentPrice: null,
      },
    ]
    const trade = equityTrade({ side: 'sell', shares: 5, price: 100, holdingId: 'h1' })
    const applied = applyTradeToPortfolio(portfolio, trade, [], null, null)
    expect(applied).toEqual({
      error: expect.objectContaining({ code: 'oversell' }),
    })
  })

  it('revert restores prior portfolio state', () => {
    const portfolio = newPortfolio()
    portfolio.id = 'p1'
    portfolio.deposits = [newOpeningDeposit(10_000)]
    portfolio.holdings = [
      {
        id: 'h1',
        symbol: 'AAPL',
        sharesHeld: 10,
        scenarioId: null,
        basis: 'easy',
        yearOverrides: [],
        manualCurrentPrice: null,
      },
    ]
    const trade = equityTrade({
      side: 'buy',
      shares: 3,
      price: 50,
      holdingId: 'h1',
      applyToPortfolio: true,
    })
    const applied = applyTradeToPortfolio(portfolio, trade, [], null, null)
    if ('error' in applied) throw new Error('expected apply')
    const reverted = revertTradeFromPortfolio(
      applied.portfolio,
      applied.trade,
      null,
      null,
    )
    expect(reverted.holdings[0]!.sharesHeld).toBe(10)
    expect(reverted.deposits[0]!.amount).toBe(10_000)
  })
})

describe('portfolioTradeOrchestration', () => {
  it('edit reverts prior apply before new apply', () => {
    const portfolio = newPortfolio()
    portfolio.id = 'p1'
    portfolio.deposits = [newOpeningDeposit(20_000)]
    portfolio.holdings = [
      {
        id: 'h1',
        symbol: 'AAPL',
        sharesHeld: 0,
        scenarioId: null,
        basis: 'easy',
        yearOverrides: [],
        manualCurrentPrice: null,
      },
    ]

    const first = equityTrade({
      id: 't1',
      side: 'buy',
      shares: 4,
      price: 100,
      holdingId: 'h1',
      applyToPortfolio: true,
    })
    let trades = emptyPortfolioTrades()
    const save1 = planPortfolioTradeSave(trades, portfolio, [], first, null)
    expect(save1.ok).toBe(true)
    if (!save1.ok) return
    trades = save1.trades
    expect(save1.portfolio.holdings[0]!.sharesHeld).toBe(4)

    const edited = { ...first, shares: 2, applyToPortfolio: true }
    const save2 = planPortfolioTradeSave(trades, save1.portfolio, [], edited, null)
    expect(save2.ok).toBe(true)
    if (!save2.ok) return
    expect(save2.portfolio.holdings[0]!.sharesHeld).toBe(2)
    expect(save2.portfolio.deposits[0]!.amount).toBe(19_800)
  })

  it('delete reverts applied trade', () => {
    const portfolio = newPortfolio()
    portfolio.id = 'p1'
    portfolio.deposits = [newOpeningDeposit(5_000)]
    portfolio.holdings = [
      {
        id: 'h1',
        symbol: 'AAPL',
        sharesHeld: 1,
        scenarioId: null,
        basis: 'easy',
        yearOverrides: [],
        manualCurrentPrice: null,
      },
    ]
    const trade = equityTrade({
      id: 't-del',
      side: 'sell',
      shares: 1,
      price: 200,
      holdingId: 'h1',
      applyToPortfolio: true,
    })
    const save = planPortfolioTradeSave(emptyPortfolioTrades(), portfolio, [], trade, null)
    expect(save.ok).toBe(true)
    if (!save.ok) return

    const del = planPortfolioTradeDelete(save.trades, save.portfolio, 't-del', null)
    expect(del).not.toBeNull()
    expect(del!.portfolio.holdings[0]!.sharesHeld).toBe(1)
    expect(del!.portfolio.deposits[0]!.amount).toBe(5_000)
  })
})

describe('trimIntendedActionsForTrade', () => {
  it('partial trim leaves reduced action', () => {
    const portfolio = newPortfolio()
    const action: PortfolioAction = {
      id: 'a1',
      type: 'sell',
      holdingId: 'h1',
      year: 2026,
      shares: 10,
    }
    portfolio.actions = [action]
    const { portfolio: next, trims } = trimIntendedActionsForTrade(
      portfolio,
      'h1',
      'sell',
      2026,
      4,
    )
    expect(trims[0]!.sharesTrimmed).toBe(4)
    expect(next.actions[0]!.shares).toBe(6)
  })
})