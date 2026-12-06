import { describe, expect, it } from 'vitest'
import { performance } from 'perf_hooks'
import type { PortfolioExternalCashFlow, PortfolioTrade } from '../../src/types'
import type { PerfDisplayContext } from '../../src/lib/portfolioTradeFx'
import { newPortfolio } from '../../src/lib/portfolio'
import {
  buildFullReturnProgression,
  computeEquitySymbolTimeWeightedReturn,
  computeEquitySymbolsTimeWeightedReturnBatch,
} from '../../src/lib/portfolioReturnProgression'
import { runWithReturnProgressionNavMemo } from '../../src/lib/returnProgressionNavMemo'

const perfCtx: PerfDisplayContext = {
  displayCurrency: 'USD',
  usdToChf: 0.88,
  quoteCurrencyBySymbol: {},
}

function addUtcDays(isoDate: string, days: number): string {
  const t = Date.parse(`${isoDate}T12:00:00Z`)
  const d = new Date(t + days * 86_400_000)
  return `${d.getUTCFullYear()}-${String(d.getUTCMonth() + 1).padStart(2, '0')}-${String(d.getUTCDate()).padStart(2, '0')}`
}

function makeMultiSymbolBook(symbolCount: number, tradesPerSymbol: number) {
  const symbols = Array.from({ length: symbolCount }, (_, i) => `SYM${String(i).padStart(2, '0')}`)
  const trades: PortfolioTrade[] = []
  for (const sym of symbols) {
    let d = '2023-03-01'
    for (let i = 0; i < tradesPerSymbol; i++) {
      trades.push({
        id: `${sym}-${i}`,
        portfolioId: 'p1',
        symbol: sym,
        side: 'buy',
        tradeDate: d,
        shares: 1,
        price: 100 + (i % 7),
        currency: 'USD',
      })
      d = addUtcDays(d, 4)
    }
  }
  trades.sort((a, b) => a.tradeDate.localeCompare(b.tradeDate) || a.id.localeCompare(b.id))
  const flows: PortfolioExternalCashFlow[] = [
    {
      id: 'w1',
      portfolioId: 'p1',
      flowDate: '2023-01-15',
      amount: 50_000,
      direction: 'deposit',
      currency: 'USD',
    },
  ]
  const asOf = '2026-06-01'
  const histories = Object.fromEntries(
    symbols.map((s) => [s, [{ date: '2023-01-01', close: 100 }]]),
  )
  return { symbols, trades, flows, asOf, histories }
}

describe('computeEquitySymbolsTimeWeightedReturnBatch', () => {
  it('matches per-symbol progression for each equity row', () => {
    const { symbols, trades, asOf, histories } = makeMultiSymbolBook(6, 25)
    const portfolio = { ...newPortfolio('Batch'), id: 'p1', currentCash: 0 }
    const base = { portfolio, scenarios: [], historiesBySymbol: histories, asOfDate: asOf, perfCtx }
    const tradesBySym = new Map<string, PortfolioTrade[]>()
    for (const t of trades) {
      const list = tradesBySym.get(t.symbol) ?? []
      list.push(t)
      tradesBySym.set(t.symbol, list)
    }
    const batch = computeEquitySymbolsTimeWeightedReturnBatch(
      symbols,
      (sym) => tradesBySym.get(sym) ?? [],
      base,
      { performanceScopeSymbol: null },
    )
    for (const sym of symbols) {
      const single = computeEquitySymbolTimeWeightedReturn(
        sym,
        tradesBySym.get(sym) ?? [],
        base,
        [],
        { equitySymbolCount: symbols.length, performanceScopeSymbol: null },
      )
      expect(batch.get(sym)?.status).toBe(single.status)
      if (single.twr != null && batch.get(sym)?.twr != null) {
        expect(batch.get(sym)!.twr!).toBeCloseTo(single.twr!, 10)
      } else {
        expect(batch.get(sym)?.twr).toBe(single.twr)
      }
    }
  })
})

describe('~20 equity positions panel-equivalent CPU budget', () => {
  const { symbols, trades, flows, asOf, histories } = makeMultiSymbolBook(20, 22)
  const portfolio = { ...newPortfolio('Robin-shaped'), id: 'p1', currentCash: 25_000 }

  it('combined book progression + batched symbol TWR under 420ms', () => {
    const base = { portfolio, scenarios: [], historiesBySymbol: histories, asOfDate: asOf, perfCtx }
    const tradesBySym = new Map<string, PortfolioTrade[]>()
    for (const t of trades) {
      const list = tradesBySym.get(t.symbol) ?? []
      list.push(t)
      tradesBySym.set(t.symbol, list)
    }
    const t0 = performance.now()
    runWithReturnProgressionNavMemo(() => {
      buildFullReturnProgression({
        ...base,
        trades,
        externalFlows: flows,
      })
      computeEquitySymbolsTimeWeightedReturnBatch(
        symbols,
        (sym) => tradesBySym.get(sym) ?? [],
        base,
        { performanceScopeSymbol: null },
      )
    })
    const ms = performance.now() - t0
    expect(ms).toBeLessThan(420)
  })
})