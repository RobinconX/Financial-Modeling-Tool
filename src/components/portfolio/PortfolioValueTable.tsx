import { useMemo, useState } from 'react'
import { formatMoney, formatPercent } from '../../lib/format'
import { AnchorPopover } from '../common/AnchorPopover'
import { InlineDetailTooltip } from '../common/InlineDetailTooltip'
import { toDisplay } from '../../lib/fx'
import {
  actionTradePrice,
  depositInYear,
  getActions,
  openingCashUsd,
  holdingDisplayName,
  holdingLiveValue,
  orderPortfolioGridDisplayRows,
  sortPortfolioEquityRows,
  type PortfolioValueTableSortDir,
  type PortfolioValueTableSortKey,
} from '../../lib/portfolio'
import { isPortfolioChartRowNavigable } from '../../lib/portfolioFocus'
import { investedForRoiDisplay, simpleRoi } from '../../lib/portfolioContributions'
import type {
  DisplayCurrency,
  PortfolioAction,
  PortfolioContributionsState,
  PortfolioGrid,
  PortfolioGridRow,
  PortfolioHolding,
  SavedPortfolio,
  SavedScenario,
} from '../../types'
import type { DepositResolveContext } from '../../lib/portfolio'
import { CashLiquidityTooltip } from './CashLiquidityTooltip'
import { OpeningCashInlineEditor } from './OpeningCashInlineEditor'
import { PortfolioYearActionsEditor } from './PortfolioYearActionsEditor'

type Props = {
  grid: PortfolioGrid
  portfolio?: SavedPortfolio | null
  scenarios?: SavedScenario[]
  displayCurrency?: DisplayCurrency
  usdToChf?: number | null
  contributions?: PortfolioContributionsState | null
  depositCtx?: DepositResolveContext | null
  /** Unresolved cash rows for liquidity tooltips (surplus / CHF need-FX detection). */
  cashTimelinePortfolio?: SavedPortfolio | null
  onChange?: (patch: Partial<SavedPortfolio>) => void
  /** Chart table → Cash / Positions / Growth workspace tab */
  onPositionNavigate?: (row: PortfolioGridRow) => void
}

/** Live "Now" values: opening cash + live holding values (matches chart Now bar). */
function buildNowValues(
  grid: PortfolioGrid,
  portfolio: SavedPortfolio,
  scenarios: SavedScenario[],
  usdToChf: number | null,
): Map<string, number | null> {
  const byScenario = new Map(scenarios.map((s) => [s.id, s]))
  const holdingsById = new Map(portfolio.holdings.map((h) => [h.id, h]))
  const opening = openingCashUsd(portfolio, usdToChf)
  const byKey = new Map<string, number | null>()

  let equitySum = 0
  for (const row of grid.rows) {
    if (row.kind === 'equity' && row.holdingId) {
      const h = holdingsById.get(row.holdingId)
      if (!h) {
        byKey.set(row.key, null)
        continue
      }
      const sc =
        h.scenarioId && !h.manualOnly ? (byScenario.get(h.scenarioId) ?? null) : null
      const v = holdingLiveValue(h, sc)
      byKey.set(row.key, v)
      if (v != null && Number.isFinite(v)) equitySum += v
    } else if (row.kind === 'cash') {
      byKey.set(row.key, opening)
    } else if (row.kind === 'growth') {
      byKey.set(row.key, null)
    }
  }

  for (const row of grid.rows) {
    if (row.kind === 'total') byKey.set(row.key, equitySum + opening)
  }

  const out = new Map<string, number | null>()
  for (const row of grid.rows) {
    out.set(row.key, byKey.get(row.key) ?? null)
  }
  return out
}

export function PortfolioValueTable({
  grid,
  portfolio = null,
  scenarios = [],
  displayCurrency = 'USD',
  usdToChf = null,
  contributions = null,
  depositCtx = null,
  cashTimelinePortfolio = null,
  onChange,
  onPositionNavigate,
}: Props) {
  const currentYear = new Date().getFullYear()
  const cashPlanPortfolio = cashTimelinePortfolio ?? portfolio
  const showNow = portfolio != null
  const canEdit = portfolio != null && onChange != null
  const [sortKey, setSortKey] = useState<PortfolioValueTableSortKey>('value')
  const [sortDir, setSortDir] = useState<PortfolioValueTableSortDir>('desc')
  const [openActionCell, setOpenActionCell] = useState<string | null>(null)

  const nowByKey = useMemo(() => {
    if (!portfolio) return null
    return buildNowValues(grid, portfolio, scenarios, usdToChf)
  }, [grid, portfolio, scenarios, usdToChf])

  const currentYearIdx = grid.years.indexOf(currentYear)

  const valueForSort = useMemo(() => {
    return (row: PortfolioGridRow): number | null => {
      if (showNow && nowByKey) {
        return nowByKey.get(row.key) ?? null
      }
      if (currentYearIdx >= 0) {
        return row.values[currentYearIdx] ?? null
      }
      return null
    }
  }, [showNow, nowByKey, currentYearIdx])

  const displayRows = useMemo(() => {
    const sortedEquity = sortPortfolioEquityRows(
      grid.rows,
      sortKey,
      sortDir,
      valueForSort,
    )
    return orderPortfolioGridDisplayRows(grid, sortedEquity)
  }, [grid, sortKey, sortDir, valueForSort])

  function toggleSort(key: PortfolioValueTableSortKey) {
    if (sortKey === key) {
      setSortDir((d) => (d === 'asc' ? 'desc' : 'asc'))
      return
    }
    setSortKey(key)
    setSortDir(key === 'label' ? 'asc' : 'desc')
  }

  function sortMark(key: PortfolioValueTableSortKey, label: string) {
    if (sortKey !== key) return label
    return `${label}${sortDir === 'asc' ? ' ↑' : ' ↓'}`
  }

  if (grid.years.length === 0 && !showNow) {
    return (
      <p className="text-sm text-white/40">
        Add holdings with shares (or cash) to see portfolio values by year.
      </p>
    )
  }

  const cashRow = grid.rows.find((r) => r.kind === 'cash')
  const hasNegativeCash = cashRow?.values.some((v) => v != null && v < 0) ?? false

  // Column order: past years → Now → current/future years (matches chart)
  const pastYears = grid.years
    .map((y, i) => ({ y, i }))
    .filter(({ y }) => y < currentYear)
  const futureYears = grid.years
    .map((y, i) => ({ y, i }))
    .filter(({ y }) => y >= currentYear)

  function fmt(v: number) {
    return formatMoney(toDisplay(v, displayCurrency, usdToChf), displayCurrency)
  }

  function cellClass(row: PortfolioGridRow, v: number | null, isNowCol = false) {
    const negative = v != null && v < 0
    return `px-3 py-2 tabular-nums ${isNowCol ? 'bg-white/[0.04] ' : ''}${
      row.kind === 'total'
        ? 'text-emerald-300'
        : negative
          ? 'text-amber-300'
          : isNowCol
            ? 'text-white/90'
            : 'text-white/80'
    }`
  }

  function renderReadOnlyValue(
    v: number | null,
    hint?: string,
    side: 'top' | 'bottom' = 'bottom',
    hintLabel = 'Planned action this year',
  ) {
    return (
      <span className="inline-flex items-center gap-1">
        {v == null ? <span className="text-white/20">—</span> : fmt(v)}
        {hint ? (
          <InlineDetailTooltip
            label={hintLabel}
            align="end"
            side={side}
            trigger="▸"
            panelClassName="!w-52 max-h-36 overflow-y-auto"
          >
            {hint.split('\n').map((line) => (
              <span key={line} className="block">
                {line}
              </span>
            ))}
          </InlineDetailTooltip>
        ) : null}
      </span>
    )
  }

  function actionCellKey(row: PortfolioGridRow, year: number) {
    return `${row.key}::${year}`
  }

  function equityHasPlannedAction(row: PortfolioGridRow, year: number): boolean {
    if (!portfolio || row.kind !== 'equity' || !row.holdingId) return false
    return getActions(portfolio).some(
      (a) =>
        a.holdingId === row.holdingId && a.year === year && a.shares > 0,
    )
  }

  function renderEquityYearCell(
    row: PortfolioGridRow,
    year: number,
    v: number | null,
    tipSide: 'top' | 'bottom',
  ) {
    if (!canEdit || !portfolio || !row.holdingId) {
      const hint =
        portfolio && row.holdingId
          ? valueCellHint(row, year, false, portfolio, scenarios, fmt)
          : undefined
      return renderReadOnlyValue(v, hint, tipSide)
    }
    const cellKey = actionCellKey(row, year)
    const hasAction = equityHasPlannedAction(row, year)
    const open = openActionCell === cellKey

    return (
      <span className="group/cell inline-flex items-center gap-0.5">
        {v == null ? <span className="text-white/20">—</span> : fmt(v)}
        {hasAction ? (
          <AnchorPopover
            label="Edit planned action"
            open={open}
            onOpenChange={(next) => setOpenActionCell(next ? cellKey : null)}
            align="end"
            side={tipSide}
            panelClassName="!w-[min(20rem,calc(100vw-2rem))]"
            trigger={
              <button
                type="button"
                className="inline-flex items-center justify-center text-sky-300/80 transition hover:text-sky-200 focus:outline-none focus-visible:ring-2 focus-visible:ring-emerald-500/40"
                aria-label="Edit planned action"
              >
                ▸
              </button>
            }
          >
            <PortfolioYearActionsEditor
              portfolio={portfolio}
              holdingId={row.holdingId}
              columnYear={year}
              scenarios={scenarios}
              displayCurrency={displayCurrency}
              usdToChf={usdToChf}
              onChange={onChange!}
            />
          </AnchorPopover>
        ) : (
          <AnchorPopover
            label="Add planned action"
            open={open}
            onOpenChange={(next) => setOpenActionCell(next ? cellKey : null)}
            align="end"
            side={tipSide}
            panelClassName="!w-[min(20rem,calc(100vw-2rem))]"
            trigger={
              <button
                type="button"
                className="inline-flex h-4 w-4 items-center justify-center rounded text-[11px] font-light text-white/30 opacity-0 transition hover:text-white/50 focus:opacity-40 focus:outline-none focus-visible:ring-2 focus-visible:ring-emerald-500/40 group-hover/cell:opacity-35"
                aria-label="Add planned action"
              >
                +
              </button>
            }
          >
            <PortfolioYearActionsEditor
              portfolio={portfolio}
              holdingId={row.holdingId}
              columnYear={year}
              scenarios={scenarios}
              displayCurrency={displayCurrency}
              usdToChf={usdToChf}
              onChange={onChange!}
            />
          </AnchorPopover>
        )}
      </span>
    )
  }

  function renderYearCell(
    row: PortfolioGridRow,
    year: number,
    v: number | null,
    tipSide: 'top' | 'bottom',
  ) {
    if (row.kind === 'equity') {
      return renderEquityYearCell(row, year, v, tipSide)
    }
    if (row.kind === 'cash') {
      if (portfolio && cashPlanPortfolio && year >= currentYear) {
        return (
          <span className="group/cell inline-flex items-center gap-0.5">
            {v == null ? <span className="text-white/20">—</span> : fmt(v)}
            <CashLiquidityTooltip
              portfolio={cashPlanPortfolio}
              scenarios={scenarios}
              column="year"
              year={year}
              displayCurrency={displayCurrency}
              usdToChf={usdToChf}
              depositCtx={depositCtx}
              fmt={fmt}
              side={tipSide}
              currentYear={currentYear}
            />
          </span>
        )
      }
      return v == null ? <span className="text-white/20">—</span> : fmt(v)
    }
    return renderReadOnlyValue(v, undefined, tipSide)
  }

  return (
    <div className="space-y-2">
      {hasNegativeCash && (
        <p className="rounded-lg border border-amber-500/30 bg-amber-500/10 px-3 py-2 text-xs text-amber-200">
          Cash is negative in one or more years — planned buys exceed cash + deposits.
        </p>
      )}
      <div className="table-shell">
        <table className="min-w-[480px] text-sm">
          <thead className="text-[11px] uppercase tracking-wider text-white/45">
            <tr>
              <th className="sticky left-0 z-10 bg-[#141a22] px-3 py-2 font-medium">
                <button
                  type="button"
                  className={`text-left transition ${
                    sortKey === 'label' ? 'text-emerald-300' : 'hover:text-white/70'
                  }`}
                  onClick={() => toggleSort('label')}
                  title="Sort by position name"
                >
                  {sortMark('label', 'Position')}
                </button>
              </th>
              {pastYears.map(({ y }) => (
                <th key={y} className="px-3 py-2 font-medium tabular-nums">
                  {y}
                </th>
              ))}
              {showNow && (
                <th className="bg-white/[0.06] px-3 py-2 font-medium tabular-nums">
                  <button
                    type="button"
                    className={`transition ${
                      sortKey === 'value' ? 'text-emerald-300' : 'text-white/70 hover:text-white'
                    }`}
                    onClick={() => toggleSort('value')}
                    title="Sort by current value (Now)"
                  >
                    {sortMark('value', 'Now')}
                  </button>
                </th>
              )}
              {futureYears.map(({ y }) => (
                <th key={y} className="px-3 py-2 font-medium tabular-nums">
                  {y}
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {displayRows.map((row) => (
              <tr
                key={`${row.key}::${row.label}`}
                className={`border-t border-white/5 ${
                  row.kind === 'total'
                    ? 'bg-emerald-500/10 font-semibold'
                    : row.kind === 'growth'
                      ? 'bg-emerald-500/5'
                      : row.kind === 'cash'
                        ? hasNegativeCash
                          ? 'bg-amber-500/5'
                          : 'bg-white/[0.02]'
                        : ''
                }`}
              >
                <td className="sticky left-0 z-10 bg-[#0f141b] px-3 py-2">
                  {onPositionNavigate && isPortfolioChartRowNavigable(row) ? (
                    <button
                      type="button"
                      className={`max-w-full truncate text-left underline decoration-transparent decoration-1 underline-offset-2 transition hover:decoration-current ${
                        row.kind === 'growth' ? 'text-emerald-300' : 'text-white/90'
                      }`}
                      title={`Open ${row.label} on its tab`}
                      onClick={() => onPositionNavigate(row)}
                    >
                      {row.label}
                    </button>
                  ) : (
                    <div
                      className={
                        row.kind === 'total' || row.kind === 'growth'
                          ? 'text-emerald-300'
                          : 'text-white/90'
                      }
                      title={row.label}
                    >
                      {row.label}
                    </div>
                  )}
                  {row.warning && (
                    <div className="text-[11px] text-amber-300/90">{row.warning}</div>
                  )}
                </td>
                {pastYears.map(({ y, i }) => {
                  const v = row.values[i] ?? null
                  const tipSide =
                    row.kind === 'equity' ? 'bottom' : row.kind === 'cash' ? 'bottom' : 'top'
                  return (
                    <td key={`${row.key}-${y}`} className={cellClass(row, v)}>
                      {renderYearCell(row, y, v, tipSide)}
                    </td>
                  )
                })}
                {showNow && nowByKey && (
                  <td className={cellClass(row, nowByKey.get(row.key) ?? null, true)}>
                    {row.kind === 'cash' && canEdit && portfolio ? (
                      <span className="group/cell inline-flex items-center gap-0.5">
                        <OpeningCashInlineEditor
                          portfolio={portfolio}
                          displayCurrency={displayCurrency}
                          usdToChf={usdToChf}
                          valueUsdBook={nowByKey.get(row.key) ?? null}
                          onChange={onChange!}
                          fmt={fmt}
                        />
                        <CashLiquidityTooltip
                          portfolio={cashPlanPortfolio ?? portfolio}
                          scenarios={scenarios}
                          column="now"
                          displayCurrency={displayCurrency}
                          usdToChf={usdToChf}
                          depositCtx={depositCtx}
                          fmt={fmt}
                          side="bottom"
                          currentYear={currentYear}
                        />
                      </span>
                    ) : row.kind === 'cash' && portfolio ? (
                      <span className="group/cell inline-flex items-center gap-0.5">
                        {renderReadOnlyValue(nowByKey.get(row.key) ?? null)}
                        <CashLiquidityTooltip
                          portfolio={cashPlanPortfolio ?? portfolio}
                          scenarios={scenarios}
                          column="now"
                          displayCurrency={displayCurrency}
                          usdToChf={usdToChf}
                          depositCtx={depositCtx}
                          fmt={fmt}
                          side="top"
                          currentYear={currentYear}
                        />
                      </span>
                    ) : (
                      renderReadOnlyValue(nowByKey.get(row.key) ?? null)
                    )}
                  </td>
                )}
                {futureYears.map(({ y, i }) => {
                  const v = row.values[i] ?? null
                  const tipSide =
                    row.kind === 'equity' ? 'bottom' : row.kind === 'cash' ? 'bottom' : 'top'
                  return (
                    <td key={`${row.key}-${y}`} className={cellClass(row, v)}>
                      {renderYearCell(row, y, v, tipSide)}
                    </td>
                  )
                })}
              </tr>
            ))}
            {contributions ? (
              <tr className="border-t border-white/10 bg-white/[0.02]">
                <td className="sticky left-0 z-10 bg-[#0f141b] px-3 py-2 text-white/70">ROI</td>
                {pastYears.map(({ y, i }) => {
                  const total = grid.rows.find((r) => r.kind === 'total')?.values[i] ?? null
                  return (
                    <td key={`roi-${y}`} className="px-3 py-2 tabular-nums text-white/70">
                      {roiCell(total, contributions, y, displayCurrency, usdToChf, portfolio, false)}
                    </td>
                  )
                })}
                {showNow && nowByKey ? (
                  <td className="bg-white/[0.04] px-3 py-2 tabular-nums text-white/80">
                    {roiCell(
                      nowByKey.get('total') ?? null,
                      contributions,
                      currentYear,
                      displayCurrency,
                      usdToChf,
                      portfolio,
                      true,
                    )}
                  </td>
                ) : null}
                {futureYears.map(({ y, i }) => {
                  const total = grid.rows.find((r) => r.kind === 'total')?.values[i] ?? null
                  return (
                    <td key={`roi-${y}`} className="px-3 py-2 tabular-nums text-white/70">
                      {roiCell(total, contributions, y, displayCurrency, usdToChf, portfolio, false)}
                    </td>
                  )
                })}
              </tr>
            ) : null}
          </tbody>
        </table>
      </div>
    </div>
  )
}

function fmtQty(n: number): string {
  return n.toLocaleString(undefined, { maximumFractionDigits: 4 })
}

function describeAction(
  a: PortfolioAction,
  holding: PortfolioHolding,
  scenarios: SavedScenario[],
  currentYear: number,
  fmt: (v: number) => string,
): string {
  const sc =
    holding.scenarioId && !holding.manualOnly
      ? (scenarios.find((s) => s.id === holding.scenarioId) ?? null)
      : null
  const px = actionTradePrice(a, holding, sc, currentYear)
  const name = holdingDisplayName(holding)
  const unit = holding.option ? 'contract' : 'sh'
  const cash = px != null && px > 0 ? a.shares * px : null
  if (a.type === 'sell') {
    return cash != null
      ? `Sell ${fmtQty(a.shares)} ${unit} of ${name} at ${fmt(px!)} → ${fmt(cash)} to Cash`
      : `Sell ${fmtQty(a.shares)} ${unit} of ${name} → proceeds to Cash`
  }
  return cash != null
    ? `Buy ${fmtQty(a.shares)} ${unit} of ${name} at ${fmt(px!)} → ${fmt(cash)} from Cash`
    : `Buy ${fmtQty(a.shares)} ${unit} of ${name} → paid from Cash`
}

function valueCellHint(
  row: PortfolioGridRow,
  year: number | null,
  isNow: boolean,
  portfolio: SavedPortfolio,
  scenarios: SavedScenario[],
  fmt: (v: number) => string,
): string | undefined {
  if (isNow || year == null) return undefined
  const currentYear = new Date().getFullYear()
  const actions = getActions(portfolio)
  const holdingsById = new Map(portfolio.holdings.map((h) => [h.id, h]))
  const lines: string[] = []

  if (row.kind === 'equity' && row.holdingId) {
    const h = holdingsById.get(row.holdingId)
    if (!h) return undefined
    for (const a of actions) {
      if (a.holdingId !== h.id || a.year !== year || !(a.shares > 0)) continue
      lines.push(describeAction(a, h, scenarios, currentYear, fmt))
    }
  } else if (row.kind === 'cash') {
    const dep = depositInYear(portfolio, year, currentYear)
    if (dep > 0) lines.push(`Deposit ${fmt(dep)} this year`)
    const trades = actions.filter((a) => a.year === year && a.shares > 0)
    if (trades.some((a) => a.type === 'sell')) {
      lines.push('Sells add proceeds here')
    }
    if (trades.some((a) => a.type === 'buy')) {
      lines.push('Buys spend Cash')
    }
  }

  return lines.length ? lines.join('\n') : undefined
}

function roiCell(
  valueUsd: number | null,
  contributions: PortfolioContributionsState,
  year: number,
  displayCurrency: DisplayCurrency,
  usdToChf: number | null,
  portfolio: SavedPortfolio | null,
  asOfNow: boolean,
): string {
  if (valueUsd == null || !Number.isFinite(valueUsd)) return '—'
  const invested = investedForRoiDisplay(
    contributions,
    year,
    displayCurrency,
    usdToChf,
    portfolio,
    new Date().getFullYear(),
    asOfNow,
  )
  if (invested == null || !(invested > 0)) return '—'
  const value = toDisplay(valueUsd, displayCurrency, usdToChf)
  const r = simpleRoi(value, invested)
  return r ? formatPercent(r.roi) : '—'
}
