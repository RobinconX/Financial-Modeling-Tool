export const FINANCIAL_CLARITY_ORIGIN = 'https://financial-clarity.robinconx.workers.dev'

export type BookChapterId =
  | '0-1'
  | '0-2'
  | '1-1'
  | '1-2'
  | '1-3'
  | '1-4'
  | '1-5'
  | '2-1'
  | '2-2'
  | '2-3'
  | '2-4'
  | '2-5'
  | '3-1'
  | '3-2'
  | '3-3'
  | '4-1'
  | '4-2'
  | '4-3'
  | '4-4'
  | '4-5'
  | '4-6'
  | '5-1'
  | '5-2'
  | '5-3'
  | '5-4'
  | '6-1'
  | '6-2'
  | '6-3'
  | '6-4'
  | '6-5'
  | '7-1'
  | '7-2'
  | '7-3'
  | '7-4'
  | '7-5'
  | '8-1'
  | '8-2'
  | '8-3'
  | '8-4'
  | '8-5'
  | '8-6'
  | '8-7'
  | '8-8'
  | '8-9'
  | '8-10'
  | 'epilogue'
  | 'a-1'
  | 'a-2'
  | 'glossary'

export type BookLang = 'en' | 'de'

export const BOOK_CHAPTERS: Record<BookChapterId, { title: string }> = {
  '0-1': { title: '0.1 Foreword' },
  '0-2': { title: '0.2 Opening' },
  '1-1': { title: '1.1 Where do I stand?' },
  '1-2': { title: '1.2 Why a toolkit first' },
  '1-3': { title: '1.3 Budgeting' },
  '1-4': { title: '1.4 Cash as a decision' },
  '1-5': { title: '1.5 Dashboard' },
  '2-1': { title: '2.1 Satisfaction' },
  '2-2': { title: '2.2 Freedom and status' },
  '2-3': { title: '2.3 Defining Enough' },
  '2-4': { title: '2.4 Ambition' },
  '2-5': { title: '2.5 Your Enough on one page' },
  '3-1': { title: '3.1 Compounding' },
  '3-2': { title: '3.2 Limits of compounding' },
  '3-3': { title: '3.3 Early money' },
  '4-1': { title: '4.1 The three levers' },
  '4-2': { title: '4.2 Lifestyle inflation' },
  '4-3': { title: '4.3 Building the calculation' },
  '4-4': { title: '4.4 Uncertainty' },
  '4-5': { title: '4.5 Dividends' },
  '4-6': { title: '4.6 Your calculation on one page' },
  '5-1': { title: '5.1 CoastFIRE' },
  '5-2': { title: '5.2 Options on work' },
  '5-3': { title: '5.3 What you can move yourself' },
  '5-4': { title: '5.4 Your coast point on one page' },
  '6-1': { title: '6.1 Starting early' },
  '6-2': { title: '6.2 Slight Edge' },
  '6-3': { title: '6.3 Mini-workflow' },
  '6-4': { title: '6.4 Exercises' },
  '6-5': { title: '6.5 Your first move' },
  '7-1': { title: '7.1 Volatility and loss' },
  '7-2': { title: '7.2 Three pots' },
  '7-3': { title: '7.3 The market return' },
  '7-4': { title: '7.4 Angel investing' },
  '7-5': { title: '7.5 Your risk on one page' },
  '8-1': { title: '8.1 The frame' },
  '8-2': { title: '8.2 Learning capital' },
  '8-3': { title: '8.3 Role models and their process' },
  '8-4': { title: '8.4 Fair valuation' },
  '8-5': { title: '8.5 Management and culture' },
  '8-6': { title: '8.6 Patterns' },
  '8-7': { title: '8.7 Sentiment' },
  '8-8': { title: '8.8 Single-stock risks' },
  '8-9': { title: '8.9 Singularity Scalers' },
  '8-10': { title: '8.10 Your thesis on one page' },
  epilogue: { title: 'Epilogue' },
  'a-1': { title: 'A.1 Sources' },
  'a-2': { title: 'A.2 Sources pack' },
  glossary: { title: 'Glossary' },
}

/** Feature guide id → 1–3 most relevant book chapter anchors. */
export const GUIDE_BOOK_CHAPTERS: Record<string, BookChapterId[]> = {
  overview: ['1-1', '1-5', '4-3'],
  'overview.scenarios': ['1-5', '4-4'],
  'overview.chart': ['1-5', '2-3', '2-5'],
  'overview.series': ['7-2', '6-3'],
  'overview.runway': ['5-1', '5-2', '5-4'],
  'income-cost': ['1-3', '4-1', '4-2'],
  'income-cost.budget': ['1-3', '4-1', '4-2'],
  'income-cost.monthly': ['1-3', '1-4'],
  savings: ['1-4', '3-1', '6-1'],
  'savings.accounts': ['1-4', '3-1', '6-1'],
  'savings.progression': ['3-1', '3-3'],
  history: ['1-5', '6-3'],
  'savings.actuals': ['1-5', '6-3'],
  'portfolio.actuals': ['1-5', '6-3'],
  portfolio: ['6-3', '7-2', '7-3'],
  'portfolio.chart': ['6-3', '7-2', '7-3'],
  'portfolio.cash': ['1-4', '4-5'],
  'portfolio.positions': ['7-2', '8-1', '8-8'],
  'portfolio.growth': ['3-1', '3-2'],
  'portfolio.goal': ['2-3', '3-3', '5-1'],
  'portfolio.performance': ['7-1', '7-3', '8-2'],
  projections: ['8-1', '8-4', '8-9'],
  'projections.analyze': ['8-1', '8-4', '8-9'],
  'projections.thesis': ['8-10', '8-5', '8-6'],
  'projections.comps': ['8-4', '8-3'],
  'comparables.cagrChart': ['8-4', '8-3'],
  'comparables.upsideChart': ['8-4', '8-7'],
  'comparables.tradeMarkers': ['7-1', '7-3', '8-2'],
}

export function bookChapterUrl(id: BookChapterId, lang: BookLang = 'en'): string {
  return `${FINANCIAL_CLARITY_ORIGIN}/${lang}/#${id}`
}

export type BookChapterLink = {
  id: BookChapterId
  title: string
  href: string
}

export function resolveBookChapterLinks(
  ids: BookChapterId[],
  lang: BookLang = 'en',
): BookChapterLink[] {
  return ids.map((id) => ({
    id,
    title: BOOK_CHAPTERS[id].title,
    href: bookChapterUrl(id, lang),
  }))
}