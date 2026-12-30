import { describe, expect, it } from 'vitest'
import {
  BOOK_CHAPTERS,
  FINANCIAL_CLARITY_ORIGIN,
  GUIDE_BOOK_CHAPTERS,
  bookChapterUrl,
  resolveBookChapterLinks,
} from '../../src/lib/financialClarityBook'

describe('financialClarityBook', () => {
  it('builds English chapter URLs with hash anchors', () => {
    expect(bookChapterUrl('5-1')).toBe(`${FINANCIAL_CLARITY_ORIGIN}/en/#5-1`)
    expect(bookChapterUrl('0-2', 'de')).toBe(`${FINANCIAL_CLARITY_ORIGIN}/de/#0-2`)
  })

  it('resolves link labels from the chapter registry', () => {
    expect(resolveBookChapterLinks(['1-3', '4-1'])).toEqual([
      {
        id: '1-3',
        title: BOOK_CHAPTERS['1-3'].title,
        href: `${FINANCIAL_CLARITY_ORIGIN}/en/#1-3`,
      },
      {
        id: '4-1',
        title: BOOK_CHAPTERS['4-1'].title,
        href: `${FINANCIAL_CLARITY_ORIGIN}/en/#4-1`,
      },
    ])
  })

  it('maps only known chapter ids in GUIDE_BOOK_CHAPTERS', () => {
    for (const chapters of Object.values(GUIDE_BOOK_CHAPTERS)) {
      expect(chapters.length).toBeGreaterThanOrEqual(1)
      expect(chapters.length).toBeLessThanOrEqual(3)
      for (const id of chapters) {
        expect(BOOK_CHAPTERS[id], id).toBeDefined()
      }
    }
    expect(Object.keys(GUIDE_BOOK_CHAPTERS)).toHaveLength(28)
  })
})