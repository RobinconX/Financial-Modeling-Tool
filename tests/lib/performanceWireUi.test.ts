import { describe, expect, it } from 'vitest'
import { parseExternalCashCsv } from '../../src/lib/portfolioExternalCash'
import { getGuide } from '../../src/lib/teachings'

describe('wire UX consolidation', () => {
  it('CSV import still parses wire rows', () => {
    const text = 'flowDate,direction,amount,currency\n2024-01-02,deposit,10000,USD'
    const { rows, errors } = parseExternalCashCsv(text, 'p1')
    expect(errors).toHaveLength(0)
    expect(rows).toHaveLength(1)
    expect(rows[0]!.amount).toBe(10000)
  })

  it('activity guide explains Cash tab vs Value settlement cash', () => {
    const body = getGuide('portfolio.performance.activity')?.body ?? ''
    expect(body).toContain('Settlement cash today (Value chart)')
    expect(body).toContain('Current cash (Cash tab)')
  })

  it('guide documents Trade log wires and not a separate Wire transfers section', () => {
    const body = getGuide('portfolio.performance')?.body ?? ''
    expect(body).toContain('All | Equities | Options | Wires')
    expect(body).toContain('Equity**, **Option**, or **Wire**')
    expect(body).not.toContain('Wire transfers (TWR)')
    expect(body).toContain('Implied')
    expect(body).toContain('implied top-ups list')
  })
})