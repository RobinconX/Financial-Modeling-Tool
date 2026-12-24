export type ValuationBasis = 'ps' | 'pfcf' | 'pe'

export type Quote = {
  symbol: string
  name: string
  price: number
  currency: string
  marketCap: number | null
  sharesOutstanding: number | null
  /** Yahoo instrumentType when known (e.g. EQUITY, ETF, INDEX). */
  instrumentType: string | null
}

export type AnalysisMode = 'easy' | 'advanced'

export type EasyProjection = {
  id: string
  year: number
  /** Absolute projected market cap */
  projectedMarketCap: number | null
}

export type YearProjection = {
  id: string
  year: number
  /**
   * Extra shares this year vs the prior stated year (1.0 = none; 1.05 = +5% this year).
   * Shareholder equity divides mcap by the product of these yearly factors up to this year.
   */
  dilutionFactor: number
  revenue: number | null
  psMultiple: number | null
  fcf: number | null
  pfcfMultiple: number | null
  profit: number | null
  peMultiple: number | null
}

export type SeriesPoint = {
  year: number
  current?: number
  easy?: number
  ps?: number
  pfcf?: number
  pe?: number
  /** True when the value is a real assumption (not chart interpolation) */
  easyActual?: boolean
  psActual?: boolean
  pfcfActual?: boolean
  peActual?: boolean
}

export type ProjectionRow = {
  year: number
  basis: ValuationBasis | 'easy'
  marketCap: number
  /** Equity-value equivalent after dilution (= marketCap / dilutionFactor) */
  equityValue: number
  /** Cumulative shares vs today (product of yearly dilution inputs through this year). */
  dilutionFactor: number
  totalReturn: number
  cagr: number
  years: number
}

/** Persisted projection set: always stores both Easy and Advanced assumptions */
export type SavedScenario = {
  id: string
  symbol: string
  name: string
  companyName: string | null
  currency: string
  currentPrice: number | null
  currentMarketCap: number | null
  sharesOutstanding: number | null
  /** Yahoo instrumentType when saved (ETF, INDEX, …). */
  instrumentType: string | null
  mcapOverride: number | null
  easyRows: EasyProjection[]
  advancedRows: YearProjection[]
  /**
   * Free-text investment story and optional buy/sell notes (light markdown; UI only).
   */
  investmentThesis?: string
  createdAt: string
  updatedAt: string
}

export type StoragePayload = {
  version: 1
  scenarios: SavedScenario[]
}

/** Valuation basis used for one comparable row. */
export type ComparableBasis = ValuationBasis | 'easy'

export type ComparableEntry = {
  scenarioId: string
  basis: ComparableBasis
}

/** Named set of stock scenarios for side-by-side price / ROI comparison. */
export type SavedComparable = {
  id: string
  name: string
  entries: ComparableEntry[]
  /** Year whose ROI column is the sort key. Null = ticker order. */
  sortYear: number | null
  sortDir: 'desc' | 'asc'
  /**
   * Goal-gap horizon (Easy year). Null = default (2030 if present, else max Easy year).
   */
  goalYear?: number | null
  /**
   * Years to show in the table. Null / empty = none (user adds years).
   * Period or sparse set — same list.
   */
  filterYears: number[] | null
  createdAt: string
  updatedAt: string
}

export type ComparablesState = {
  version: 1
  comparables: SavedComparable[]
}

/** Optional net-worth target (CHF + year) for Overview / History overlay. */
export type NetWorthGoal = {
  id: string
  name: string
  amountChf: number
  year: number
}

/** Year mark on History / Overview charts (life event, not modeled). */
export type ChartAnnotation = {
  id: string
  year: number
  /** Optional month 1–12; omit for a year-end mark. */
  month?: number | null
  label: string
}

export type AppTab =
  | 'projections'
  | 'portfolio'
  | 'overview'
  | 'history'
  | 'income-cost'
  | 'savings'
  | 'settings'

/** Portfolio display currency (storage remains USD-based). */
export type DisplayCurrency = 'USD' | 'CHF'

// --- Income / Cost (amounts always stored in CHF) ---

export type CashflowKind = 'income' | 'cost'
export type CashflowCadence = 'recurring' | 'one-time'
export type MoneyEditField = 'monthly' | 'yearly'

/** Named budget scenario for a specific calendar year. */
export type CashflowScenario = {
  id: string
  name: string
  /** Lower = earlier in the top bar */
  sortOrder: number
  /** Calendar year this budget describes */
  year: number
}

export type CashflowLine = {
  id: string
  scenarioId: string
  kind: CashflowKind
  /** Short label (e.g. taxes, groceries, salary) */
  name: string
  /** Longer text; shown on hover of the name */
  detail?: string
  cadence: CashflowCadence
  /**
   * Recurring: annual CHF amount (source of truth; monthly = yearly / 12).
   * One-time: single CHF amount for this scenario.
   */
  yearlyAmount: number
  lastEdited?: MoneyEditField
  /**
   * Payment months (1 = Jan … 12 = Dec), sorted unique.
   * Empty or omitted = Monthly (yearly÷12 every month).
   * Non-empty = yearly split equally across selected months; rounding remainder on the last month.
   */
  months?: number[]
}

/**
 * Informative monthly draw from working balance.
 * Not part of Budget net, Sankey, or portfolio surplus deposits.
 */
export type WorkingBalanceDraw = {
  id: string
  scenarioId: string
  name: string
  sortOrder: number
  /**
   * CHF taken in each calendar month (index 0 = Jan … 11 = Dec).
   * Always length 12; invalid entries treated as 0.
   */
  amounts: number[]
}

export type IncomeCostState = {
  version: 3
  scenarios: CashflowScenario[]
  lines: CashflowLine[]
  draws: WorkingBalanceDraw[]
}

// --- Savings (amounts always stored in CHF; end-of-month balances) ---

/** How often the contribution amount is deposited (compounding is always yearly Dec→Jan). */
export type SavingsCadence = 'monthly' | 'yearly'

export type SavingsAccount = {
  id: string
  name: string
  /**
   * Actual end-of-month balances by period key ('YYYY-MM').
   * Only keys ≤ current period are used as actuals; future keys ignored.
   */
  actuals: Record<string, number>
  /** Contribution amount per contribution period (CHF) */
  contribution: number
  /** monthly = every month; yearly = once a year in January (after compound) */
  cadence: SavingsCadence
  /** Annual compounding rate in percent (applied Dec→Jan only), e.g. 3.5 */
  annualRatePercent: number
  /**
   * Last calendar year that still gets the Jan compound (Dec→Jan into this year).
   * Null/omit = compound for the whole horizon.
   */
  compoundUntilYear?: number | null
  /**
   * Last calendar year that still receives contributions.
   * Null/omit = contribute for the whole horizon.
   */
  contributeUntilYear?: number | null
  /** Lower = earlier in the table */
  sortOrder: number
  /**
   * Permanent system role. `cash` is always present, cannot be deleted, and
   * supplies prior-year Dec balance for Budget Monthly working capital.
   */
  role?: 'cash' | null
}

export type SavingsState = {
  version: 1
  accounts: SavingsAccount[]
}

/** Shared actual contributions into investing (all portfolio scenarios). ROI only. */
export type PortfolioContributionsState = {
  version: 1
  currency: DisplayCurrency
  /** Calendar year → amount in `currency`. */
  byYear: Record<string, number>
}

/** Shared end-of-month portfolio totals (all scenarios). Past bars / History. */
export type PortfolioActualsState = {
  version: 1
  currency: DisplayCurrency
  /** `YYYY-MM` → amount in `currency`. */
  byMonth: Record<string, number>
}

/** Per-portfolio cash tab snapshot kept when switching to shared cash mode. */
export type PortfolioCashStash = {
  deposits: PortfolioDeposit[]
  perpetualYearlyDeposit?: PerpetualYearlyDeposit | null
}

/** Shared opening cash + deposits for all portfolios when cash mode is `shared`. */
export type PortfolioSharedCashState = {
  version: 1
  currency: DisplayCurrency
  deposits: PortfolioDeposit[]
  perpetualYearlyDeposit?: PerpetualYearlyDeposit | null
}

/** Per-portfolio Positions tab snapshot kept when switching to shared positions mode. */
export type PortfolioPositionsStash = {
  holdings: PortfolioHolding[]
  holdingSort?: PortfolioHoldingSort
}

/** Shared holdings list for all portfolios when positions mode is `shared`. */
export type PortfolioSharedPositionsState = {
  version: 1
  holdings: PortfolioHolding[]
  holdingSort?: PortfolioHoldingSort
}

/** Per-book money-in when portfolio actuals mode is `perPortfolio`. */
export type PortfolioMoneyIn = {
  version: 1
  currency: DisplayCurrency
  byYear: Record<string, number>
}

/** Backup of value actuals + money-in before entering shared actuals mode. */
export type PortfolioActualsRecordStash = {
  actuals: Record<string, number>
  actualsCurrency: DisplayCurrency
  moneyIn: PortfolioMoneyIn
}

// --- Overview (net-worth stack config; display CHF) ---

export type OverviewSeriesType = 'portfolio' | 'savings' | 'manual' | 'incomeLeftover'
export type RunwayDrawTiming = 'growFirst' | 'drawFirst'

/**
 * Calendar year → Budget scenario binding.
 * Manual series also set `percent` of that year's available Budget net for this position;
 * anything unclaimed becomes leftover cash.
 */
export type OverviewYearBinding = {
  year: number
  incomeCostScenarioId: string
  /** type === 'manual': percent of available Budget net (0–100). Ignored on leftover. */
  percent?: number
}

export type OverviewSeries = {
  id: string
  name: string
  enabled: boolean
  sortOrder: number
  type: OverviewSeriesType
  /**
   * Optional custom stack color (#rrggbb). When unset, a shade is chosen by origin
   * (portfolio greens / savings blues / manual amber–violet / leftover pinks).
   */
  color?: string | null
  /** type === 'portfolio' */
  portfolioId?: string | null
  /** type === 'savings' */
  savingsAccountId?: string | null
  /**
   * @deprecated Prefer yearBindings. Migrated on load for incomeLeftover.
   */
  incomeCostScenarioId?: string | null
  /**
   * type === 'incomeLeftover' | 'manual': map calendar year → Budget scenario.
   * Manual bindings include percent of available cash for this position.
   * Leftover is permanent; net residual after all manual % claims.
   */
  yearBindings?: OverviewYearBinding[]
  /**
   * Flat CHF added each year after the last stated year for this series:
   * - incomeLeftover: after the last Budget binding on the Overview scenario
   *   (any manual/leftover); if none, every year from baseYear onward.
   * - manual: after this series' last year-binding; if none, every year from
   *   baseYear onward (in addition to any year-binding % claims).
   */
  perpetualYearlyChf?: number
  /**
   * type === 'manual' | 'incomeLeftover': opening balance (CHF).
   * For leftover: current unallocated cash pile (Now).
   */
  baseChf?: number
  /** type === 'manual' | 'incomeLeftover': optional annual compound % */
  annualRatePercent?: number
  /** Year when baseChf applies (defaults to year of creation) */
  baseYear?: number
  /**
   * Last calendar year this series still grows. After that: no compound /
   * perpetual growth (additions can still land). Empty = always.
   */
  compoundUntilYear?: number | null
  /**
   * Last calendar year this series still receives contributions / yearly
   * additions. Empty = always.
   */
  contributeUntilYear?: number | null
  /**
   * First calendar year this series may be drawn from on Runway.
   * Years before this are locked. Empty = always drawable.
   */
  drawLockedUntilYear?: number | null
  /**
   * When this series pays a Runway deficit.
   * growFirst (default) = compound, then draw.
   * drawFirst = draw from last year’s leftover, then compound the rest.
   */
  drawTiming?: RunwayDrawTiming | null
  /**
   * @deprecated Manual funding is yearBindings + percent.
   */
  manualYearlyChf?: number
  /**
   * @deprecated Manual funding is yearBindings + percent.
   */
  manualYearlySource?: 'leftover' | 'fixed'
}

export type RunwayDrawMode = 'percent' | 'fixed'
/** manual = typed income; ic-income = I/C income + own draw; ic-keep = I/C income + I/C costs. */
export type RunwayPeriodMode = 'manual' | 'ic-income' | 'ic-keep'

export type OverviewRunwayPeriod = {
  startYear: number
  mode: RunwayPeriodMode
  incomeCostScenarioId: string | null
  manualIncomeChf: number
  drawMode: RunwayDrawMode
  drawPercent: number
  drawFixedChf: number
}

/** Per-overview-scenario runway: ordered periods (each applies until the next). */
export type OverviewRunwayConfig = {
  periods: OverviewRunwayPeriod[]
  /** Series ids, first = drawn first on a deficit year. Empty = leftover, cash, savings, portfolios, manuals. */
  drawOrder?: string[]
}

/** Named combination of asset series (+ year range) for the Overview chart. */
export type OverviewScenario = {
  id: string
  name: string
  /**
   * Free-text note of assumptions for this scenario (UI only; not used in math).
   */
  description?: string
  sortOrder: number
  startYear: number
  endYear: number
  series: OverviewSeries[]
  runway?: OverviewRunwayConfig
}

export type OverviewState = {
  version: 2
  scenarios: OverviewScenario[]
  selectedScenarioId: string | null
}



export type PortfolioYearOverride = {
  year: number
  /** Manual position value in dollars for this year */
  valueDollars: number
}

/** Listed option contract (OCC). Now value = contracts × premium × multiplier. */
export type OptionContract = {
  underlying: string
  /** Calendar expiration YYYY-MM-DD */
  expiration: string
  right: 'C' | 'P'
  strike: number
  /** Shares per contract (US listed equity = 100) */
  multiplier: number
  occSymbol: string
}

export type PortfolioHolding = {
  id: string
  symbol: string
  /**
   * Optional display name (e.g. "AAPL Dec26 180C"). Falls back to symbol.
   * Useful for options / custom instruments.
   */
  label?: string | null
  /** Number of shares / contracts held (value = qty × price unless absolute override) */
  sharesHeld: number
  /**
   * Linked stock projection. Null = manual position (options, cash-like equity, etc.)
   * valued only via manual price and yearOverrides.
   */
  scenarioId: string | null
  basis: ValuationBasis | 'easy'
  /**
   * Absolute position $ by year (USD book). Wins over shares×price for that year.
   * Use for options mark-to-model or fixed future values without a stock scenario.
   */
  yearOverrides: PortfolioYearOverride[]
  /** Unit price when scenario has no quote, or for pure manual positions */
  manualCurrentPrice: number | null
  /**
   * When true, never uses stock projections even if symbol matches a scenario.
   * Set for options / custom instruments added as manual positions.
   */
  manualOnly?: boolean
  /** When set, this holding is a listed option; quotes refresh the premium. */
  option?: OptionContract
}

/** How a portfolio deposit amount is determined. */
export type PortfolioDepositSource = 'fixed' | 'surplus'

/**
 * A deposit of capital into the portfolio in a given year
 * (including additional deposits planned for the current year).
 * Opening cash is a deposit with `isOpening: true` (counts on the Now bar).
 */
export type PortfolioDeposit = {
  id: string
  year: number
  /**
   * Nominal amount when `source` is `fixed` (default), in `currency` (default USD).
   * Stored as entered so CHF figures do not drift when the FX rate changes.
   * Ignored for cash math when `source` is `surplus` (computed from Budget net).
   */
  amount: number
  /**
   * Denomination of `amount` for fixed deposits. Default / missing = USD (legacy).
   * Display shows this amount as-is when the portfolio display currency matches.
   */
  currency?: DisplayCurrency
  /** Opening cash already held today — at most one per portfolio when normalized. */
  isOpening?: boolean
  /**
   * `fixed` = use `amount` (+ `currency`).
   * `surplus` = deposit = max(0, scenario net yearly) × surplusPercent / 100 (CHF→USD via FX).
   * The linked Budget scenario is not modified.
   */
  source?: PortfolioDepositSource
  /** Budget scenario id when source is surplus */
  surplusScenarioId?: string | null
  /** Percent of that scenario’s yearly surplus (e.g. 50 = half of left-over) */
  surplusPercent?: number
  /**
   * How much of this planned deposit is already in the portfolio (same units as
   * `amount` for fixed; CHF for surplus before resolve). Current-year cash math
   * only adds the remainder so opening cash is not double-counted.
   */
  alreadyDeposited?: number
  /** Optional calendar month 1–12; omit for year-only timing (ledger uses assumed ordering). */
  month?: number | null
}

/**
 * Recurring deposit applied every calendar year *after* the last explicit
 * non-opening deposit year (or after the opening year if no other deposits).
 */
export type PerpetualYearlyDeposit = {
  /** Nominal amount when source is fixed, in `currency` (default USD). */
  amount: number
  /** Denomination of `amount` for fixed perpetual deposits. Missing = USD. */
  currency?: DisplayCurrency
  source?: PortfolioDepositSource
  surplusScenarioId?: string | null
  surplusPercent?: number
}

export type PortfolioActionType = 'buy' | 'sell'

/** Planned-action trim recorded when a trade applied to the portfolio. */
export type PortfolioTradeActionTrim = {
  actionId: string
  holdingId: string
  type: PortfolioActionType
  year: number
  sharesTrimmed: number
}

/** Planned buy/sell taking effect from `year` onward. */
export type PortfolioAction = {
  id: string
  type: PortfolioActionType
  holdingId: string
  year: number
  /** Shares bought or sold (always > 0). */
  shares: number
  /**
   * Optional trade share price in USD book.
   * When set (> 0), used for cash impact instead of scenario/live price for that year.
   * Null/omit = auto (scenario projection or current price).
   */
  price?: number | null
  note?: string
  /** Optional calendar month 1–12; omit for year-only timing (ledger uses assumed ordering). */
  month?: number | null
}

/**
 * Executed equity or option trade. By default the ledger does not change Positions;
 * when `applyToPortfolio` is true, cash / shares / planned actions were updated on save.
 */
export type PortfolioTradeSide = 'buy' | 'sell'

export type PortfolioTradeInstrument = 'equity' | 'option'

/** Lifecycle row for options (worthless expiry, assignment, exercise). */
export type PortfolioTradeEvent = 'trade' | 'expire' | 'assign' | 'exercise'

export type PortfolioTrade = {
  id: string
  /** Portfolio book this trade belongs to. */
  portfolioId: string
  /**
   * Equity ticker or OCC option symbol. For options, normalized OCC on load.
   * `shares` counts **contracts** when `instrument` is `option`.
   */
  symbol: string
  side: PortfolioTradeSide
  /** Calendar execution date YYYY-MM-DD. */
  tradeDate: string
  /** Equity shares or option contracts (always positive). */
  shares: number
  /**
   * Per-share execution price in `currency` (option premium per share).
   * Lifecycle events may use `0` (expire, assign without cash).
   */
  price: number
  /** Premium / trade price denomination. Default USD when omitted. */
  currency?: DisplayCurrency
  /** Commission / fees in `feesCurrency` (defaults to `currency`). */
  fees?: number
  feesCurrency?: DisplayCurrency
  note?: string
  /** Optional link to a holding row (UI prefill only). */
  holdingId?: string | null
  /** `equity` default; `option` enables short opens and contract multiplier. */
  instrument?: PortfolioTradeInstrument
  /** `trade` default; option lifecycle rows close open contracts. */
  event?: PortfolioTradeEvent
  /** Optional link to a related equity trade (e.g. assignment stock sale). */
  linkedTradeId?: string | null
  /** Shares per contract for options. Default 100. */
  multiplier?: number
  /** Denormalized OCC fields (filled from symbol when omitted). */
  underlying?: string
  right?: 'C' | 'P'
  strike?: number
  expiry?: string
  /** When true, saving this row updated opening cash, position shares, and planned actions. */
  applyToPortfolio?: boolean
  /** Trimmed planned-action shares (stored for edit/delete revert). */
  applyActionTrims?: PortfolioTradeActionTrim[]
}

export type PortfolioTradesState = {
  version: 1 | 2
  trades: PortfolioTrade[]
}

/** Wire / transfer in or out for TWR (not Cash-tab year deposits). */
export type PortfolioExternalCashDirection = 'deposit' | 'withdrawal'

export type PortfolioExternalCashFlow = {
  id: string
  portfolioId: string
  flowDate: string
  /** Positive magnitude. */
  amount: number
  direction: PortfolioExternalCashDirection
  currency: DisplayCurrency
  note?: string
}

export type PortfolioExternalCashState = {
  version: 1
  flows: PortfolioExternalCashFlow[]
}

/** Display order of holdings on the Positions tab (does not reorder stored array). */
export type PortfolioHoldingSort = 'manual' | 'symbol' | 'value'

export type SavedPortfolio = {
  id: string
  name: string
  /**
   * @deprecated Prefer deposits with isOpening. Kept for migration; normalize to 0.
   * Cash at year Y = sum(deposits year<=Y) − buys + sells.
   */
  currentCash: number
  /**
   * @deprecated Migrated into opening deposit / deposits.
   */
  cashDollars?: number
  /**
   * @deprecated Migrated into deposits.
   */
  cashByYear?: { year: number; amount: number }[]
  /**
   * Capital contributions by year. First/opening row (isOpening) is current cash.
   */
  deposits: PortfolioDeposit[]
  /**
   * Optional amount deposited every year after the last explicit deposit year.
   * Null/undefined or zero amount = off.
   */
  perpetualYearlyDeposit?: PerpetualYearlyDeposit | null
  /**
   * Annual % growth applied to the whole portfolio total after the last year
   * with stated projections (holdings scenarios, overrides, deposits, actions).
   * 0 / null / undefined = off. Grid/chart extends a fixed default horizon when on.
   */
  perpetualGrowthPercent?: number | null
  /** Planned buy/sell trades by year. */
  actions: PortfolioAction[]
  holdings: PortfolioHolding[]
  /**
   * Positions tab sort preference for this portfolio.
   * Missing = manual (storage order).
   */
  holdingSort?: PortfolioHoldingSort
  /**
   * Month-end portfolio value actuals when `portfolioActualsMode` is `perPortfolio`.
   * Omitted from saves in shared mode (lives in `PortfolioActualsState`).
   */
  actuals?: Record<string, number>
  actualsCurrency?: DisplayCurrency
  /** Money-in by year when actuals mode is per portfolio. */
  portfolioMoneyIn?: PortfolioMoneyIn | null
  /** Stash when switching to shared actuals (restore path). */
  actualsRecordStash?: PortfolioActualsRecordStash | null
  /**
   * Chart overlay: `amount` (in `currency`) at `year`. Later years:
   * V_y = V_{y-1} × (1 + ratePercent/100) + cash that year.
   * Past years use Money-in; current/future use scheduled deposits.
   * Perpetual yearly cash only after the last stated projection year.
   */
  targetCompound?: {
    amount: number
    currency: DisplayCurrency
    ratePercent: number
    year: number
  } | null
  /**
   * What-if: extra cash vs a wealth goal. Base is Now (or customStart),
   * no future deposits. Amounts in `currency`.
   */
  /**
   * Backup of this book’s cash tab before entering shared cash mode.
   * Used when switching back to per-portfolio cash (restore).
   */
  cashStash?: PortfolioCashStash | null
  /**
   * Backup of this book’s holdings before entering shared positions mode.
   * Used when switching back to per-portfolio positions (restore).
   */
  positionsStash?: PortfolioPositionsStash | null
  goalSpeed?: {
    goalAmount: number
    currency: DisplayCurrency
    /** null = use perpetualGrowthPercent */
    ratePercent: number | null
    /** null = use live Now */
    customStart: number | null
    /**
     * Projected year-end to stand on. Null = Now (or Custom if customStart is set).
     * Ignored when customStart is set.
     */
    startYear?: number | null
    /**
     * `stated` = Cash-tab planned deposits (read-only here).
     * `custom` = extras below. Missing: custom if extras exist, else stated.
     */
    extrasMode?: 'stated' | 'custom'
    extras: { id: string; year: number; amount: number }[]
  } | null
  createdAt: string
  updatedAt: string
}

export type PortfolioGridRow = {
  key: string
  kind: 'equity' | 'cash' | 'total' | 'growth'
  label: string
  holdingId?: string
  /** Parallel to years axis; null = empty cell */
  values: (number | null)[]
  warning?: string | null
}

export type PortfolioGrid = {
  years: number[]
  rows: PortfolioGridRow[]
  totals: (number | null)[]
  /** Last year with explicit inputs; years after may use perpetual growth. */
  lastStatedYear?: number
}
