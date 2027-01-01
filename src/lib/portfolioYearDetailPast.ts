import type { PortfolioChartBreakdownRow } from './portfolio'

export type PastYearDetailView = 'total' | 'positions'

const STORAGE_KEY = 'grok-lab-portfolio-past-year-detail-view'

export function readPastYearDetailView(): PastYearDetailView {
  try {
    const v = localStorage.getItem(STORAGE_KEY)
    if (v === 'positions' || v === 'total') return v
  } catch {
    /* ignore */
  }
  return 'total'
}

export function writePastYearDetailView(view: PastYearDetailView): void {
  try {
    localStorage.setItem(STORAGE_KEY, view)
  } catch {
    /* ignore */
  }
}

/** Rows that can represent today's book (exclude synthetic actual slice). */
export function nowBreakdownForPastEstimate(
  rows: PortfolioChartBreakdownRow[] | null | undefined,
): PortfolioChartBreakdownRow[] {
  return (rows ?? []).filter((r) => r.key !== 'actual' && r.value !== 0)
}

export type ScaledPastYearBreakdown = {
  rows: PortfolioChartBreakdownRow[]
  nowTotal: number
  gapToRecorded: number
}

/**
 * Scale today's position values so their mix applies to a past year's recorded total.
 * Returns null when there is nothing to scale or the current book total is zero.
 */
export function scaleNowBreakdownToYearTotal(
  nowRows: PortfolioChartBreakdownRow[],
  recordedYearTotal: number,
): ScaledPastYearBreakdown | null {
  if (!Number.isFinite(recordedYearTotal) || recordedYearTotal <= 0) return null
  const base = nowBreakdownForPastEstimate(nowRows)
  if (base.length === 0) return null
  let nowTotal = 0
  for (const r of base) {
    if (Number.isFinite(r.value)) nowTotal += r.value
  }
  if (nowTotal <= 0) return null
  const factor = recordedYearTotal / nowTotal
  const rows = base.map((r) => ({
    ...r,
    value: r.value * factor,
  }))
  return {
    rows,
    nowTotal,
    gapToRecorded: recordedYearTotal - nowTotal,
  }
}