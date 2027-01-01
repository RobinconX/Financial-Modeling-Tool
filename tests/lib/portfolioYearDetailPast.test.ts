import { describe, expect, it, vi, beforeEach, afterEach } from 'vitest'
import type { PortfolioChartBreakdownRow } from '../../src/lib/portfolio'
import {
  nowBreakdownForPastEstimate,
  readPastYearDetailView,
  scaleNowBreakdownToYearTotal,
  writePastYearDetailView,
} from '../../src/lib/portfolioYearDetailPast'

const sampleNow: PortfolioChartBreakdownRow[] = [
  { key: 'h1', ticker: 'AAPL', shares: 10, value: 1500 },
  { key: 'h2', ticker: 'MSFT', shares: 5, value: 500 },
  { key: 'cash', ticker: 'Cash', shares: null, value: 0 },
]

describe('portfolioYearDetailPast', () => {
  describe('scaleNowBreakdownToYearTotal', () => {
    it('scales position mix to the recorded year total', () => {
      const scaled = scaleNowBreakdownToYearTotal(sampleNow, 1000)!
      expect(scaled.nowTotal).toBe(2000)
      expect(scaled.gapToRecorded).toBe(-1000)
      const sum = scaled.rows.reduce((s, r) => s + r.value, 0)
      expect(sum).toBeCloseTo(1000, 5)
      expect(scaled.rows.find((r) => r.key === 'h1')?.value).toBeCloseTo(750, 5)
      expect(scaled.rows.find((r) => r.key === 'h2')?.value).toBeCloseTo(250, 5)
    })

    it('returns null when recorded total or now book is empty', () => {
      expect(scaleNowBreakdownToYearTotal([], 1000)).toBeNull()
      expect(scaleNowBreakdownToYearTotal(sampleNow, 0)).toBeNull()
      expect(
        scaleNowBreakdownToYearTotal(
          [{ key: 'actual', ticker: 'Actual', shares: null, value: 500 }],
          1000,
        ),
      ).toBeNull()
    })
  })

  describe('nowBreakdownForPastEstimate', () => {
    it('drops synthetic actual slice and zero-value rows', () => {
      const rows = nowBreakdownForPastEstimate([
        ...sampleNow,
        { key: 'actual', ticker: 'Actual', shares: null, value: 999 },
      ])
      expect(rows.map((r) => r.key)).toEqual(['h1', 'h2'])
    })
  })

  describe('past year detail view preference', () => {
    const store: Record<string, string> = {}
    beforeEach(() => {
      vi.stubGlobal('localStorage', {
        getItem: (k: string) => store[k] ?? null,
        setItem: (k: string, v: string) => {
          store[k] = v
        },
      })
    })
    afterEach(() => {
      vi.unstubAllGlobals()
      for (const k of Object.keys(store)) delete store[k]
    })

    it('defaults to total and persists positions', () => {
      expect(readPastYearDetailView()).toBe('total')
      writePastYearDetailView('positions')
      expect(readPastYearDetailView()).toBe('positions')
    })
  })
})