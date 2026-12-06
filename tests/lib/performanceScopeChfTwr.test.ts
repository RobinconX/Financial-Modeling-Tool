import { describe, expect, it } from 'vitest'
import { computePerformanceP0 } from '../../src/lib/performanceComputeBundle'
import { newPortfolio } from '../../src/lib/portfolio'
import type { PortfolioTrade, SavedScenario } from '../../src/types'
import type { PerfDisplayContext } from '../../src/lib/portfolioTradeFx'

const SOFI_TRADES: PortfolioTrade[] = [
  { id: 's1', portfolioId: 'p1', symbol: 'SOFI', side: 'buy', tradeDate: '2026-05-19', shares: 40, price: 15.05, currency: 'USD', fees: 1 },
  { id: 's2', portfolioId: 'p1', symbol: 'SOFI', side: 'buy', tradeDate: '2026-06-05', shares: 40, price: 15.69, currency: 'USD', fees: 1 },
  { id: 's3', portfolioId: 'p1', symbol: 'SOFI', side: 'buy', tradeDate: '2026-07-29', shares: 70, price: 14.95, currency: 'USD', fees: 1 },
  { id: 's4', portfolioId: 'p1', symbol: 'SOFI', side: 'buy', tradeDate: '2026-10-12', shares: 50, price: 15.27, currency: 'USD', fees: 1 },
  { id: 's5', portfolioId: 'p1', symbol: 'SOFI', side: 'buy', tradeDate: '2026-10-14', shares: 50, price: 14.24, currency: 'USD', fees: 1 },
  { id: 's6', portfolioId: 'p1', symbol: 'SOFI', side: 'buy', tradeDate: '2026-10-16', shares: 50, price: 14.42, currency: 'USD', fees: 1 },
  { id: 's7', portfolioId: 'p1', symbol: 'SOFI', side: 'buy', tradeDate: '2026-11-19', shares: 50, price: 13.63, currency: 'USD', fees: 1 },
  { id: 's8', portfolioId: 'p1', symbol: 'SOFI', side: 'buy', tradeDate: '2026-11-20', shares: 50, price: 12.69, currency: 'USD', fees: 1 },
]

const OTHER: PortfolioTrade[] = [
  { id: 'a1', portfolioId: 'p1', symbol: 'AAPL', side: 'buy', tradeDate: '2024-01-02', shares: 100, price: 180, currency: 'USD' },
  { id: 'm1', portfolioId: 'p1', symbol: 'MSFT', side: 'buy', tradeDate: '2024-06-01', shares: 50, price: 420, currency: 'USD' },
]

/** ECB-style rates on SOFI trade days only; live spot is higher (Dec CHF weakness). */
const TRADE_DATE_FX: Record<string, number> = {
  '2026-05-19': 0.76,
  '2026-06-05': 0.77,
  '2026-07-29': 0.78,
  '2026-10-12': 0.8,
  '2026-10-14': 0.81,
  '2026-10-16': 0.82,
  '2026-11-19': 0.85,
  '2026-11-20': 0.86,
}

function sofiHist() {
  const points: { date: string; close: number }[] = []
  const start = Date.parse('2026-05-01T12:00:00Z')
  const end = Date.parse('2026-12-06T12:00:00Z')
  for (let t = start; t <= end; t += 86_400_000) {
    const d = new Date(t)
    const iso = `${d.getUTCFullYear()}-${String(d.getUTCMonth() + 1).padStart(2, '0')}-${String(d.getUTCDate()).padStart(2, '0')}`
    const u =
      (t - Date.parse('2026-05-19T12:00:00Z')) /
      (end - Date.parse('2026-05-19T12:00:00Z'))
    const close = 15.05 + Math.max(0, Math.min(1, u)) * (12.95 - 15.05)
    points.push({ date: iso, close: Math.round(close * 100) / 100 })
  }
  return {
    SOFI: points,
    AAPL: [{ date: '2024-01-02', close: 200 }, { date: '2026-12-06', close: 210 }],
    MSFT: [{ date: '2024-06-01', close: 440 }, { date: '2026-12-06', close: 450 }],
  }
}

describe('scoped SOFI CHF display (Robin path)', () => {
  const portfolio = { ...newPortfolio('Book'), id: 'p1', currentCash: 15_000 }
  const scenarios: SavedScenario[] = []
  const asOfDate = '2026-12-06'
  const histories = sofiHist()
  const perfCtx: PerfDisplayContext = {
    displayCurrency: 'CHF',
    usdToChf: 0.9,
    quoteCurrencyBySymbol: { SOFI: 'USD', AAPL: 'USD', MSFT: 'USD' },
    usdToChfByTradeDate: TRADE_DATE_FX,
  }

  const returnProgressionInput = {
    trades: SOFI_TRADES,
    portfolio,
    scenarios,
    historiesBySymbol: histories,
    asOfDate,
    perfCtx,
    externalFlows: [] as const,
  }

  it('P0 worker path: negative TWR, peak portfolio ~position size not cash tab', () => {
    const p0 = computePerformanceP0({
      returnProgressionInput,
      capitalTrades: SOFI_TRADES,
      bookExternalFlows: [],
      portfolio,
      scenarios,
      historiesBySymbol: histories,
      asOfDate,
      perfCtx,
      currentYear: 2026,
      positionsOnlyPeak: true,
    })

    expect(p0.returnProgression.impliedCashTopUps.length).toBeGreaterThan(0)
    expect(p0.snapshotTwr.twr).not.toBeNull()
    expect(p0.snapshotTwr.twr!).toBeLessThan(0)
    expect(p0.snapshotTwr.twr!).toBeGreaterThan(-0.5)
    expect(p0.peakPortfolio.peakValue).toBeLessThan(8_000)
    expect(p0.peakPortfolio.peakValue).toBeGreaterThan(3_000)

    const wholePeak = computePerformanceP0({
      returnProgressionInput: { ...returnProgressionInput, trades: [...OTHER, ...SOFI_TRADES] },
      capitalTrades: [...OTHER, ...SOFI_TRADES],
      bookExternalFlows: [],
      portfolio,
      scenarios,
      historiesBySymbol: histories,
      asOfDate,
      perfCtx,
      currentYear: 2026,
      positionsOnlyPeak: false,
    }).peakPortfolio.peakValue
    expect(wholePeak).toBeGreaterThan(p0.peakPortfolio.peakValue + 10_000)
  })
})