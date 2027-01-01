import { useEffect, useMemo, useRef, useState } from 'react'
import type {
  CashflowLine,
  CashflowScenario,
  DisplayCurrency,
  OptionContract,
  PerpetualYearlyDeposit,
  PortfolioDeposit,
  PortfolioDepositSource,
  PortfolioHolding,
  PortfolioHoldingSort,
  SavedPortfolio,
  SavedScenario,
  ValuationBasis,
} from '../../types'
import {
  applyPortfolioValuesToTarget,
  cashForYear,
  depositInYear,
  getActions,
  getDeposits,
  getOpeningCash,
  openingCashDisplay,
  lastExplicitDepositYear,
  newDeposit,
  holdingDisplayName,
  holdingLiveValue,
  newHolding,
  newManualHolding,
  newOptionHolding,
  newOpeningDeposit,
  resolveCurrentPrice,
  resolveDepositAmount,
  resolvePerpetualYearlyAmount,
  type DepositResolveContext,
  type PropagatePortfolioFields,
  duplicateSurplusDepositKeys,
  withResolvedDepositAmounts,
} from '../../lib/portfolio'
import {
  isStaleIncomeCostScenarioId,
  MONTH_LABELS,
  scenarioDisplayName,
  scenarioTotals,
} from '../../lib/incomeCost'
import { FeatureGuideButton } from '../guides/FeatureGuideButton'
import { formatMoney, formatPrice, parseMoney } from '../../lib/format'
import { amountToDisplay, fixedAmountToUsd, fromDisplay, toDisplay } from '../../lib/fx'
import { HoldingActionsEditor } from './PortfolioActionsEditor'
import { PortfolioOptionPicker } from './PortfolioOptionPicker'
import { optionIsExpired, optionLabel } from '../../lib/optionContract'
import { ConfirmDialog } from '../common/ConfirmDialog'
import { DeleteUsageBody } from '../common/DeleteUsageBody'
import { portfolioHoldingDeleteDetail } from '../../lib/deleteUsage'
import { SymbolQuoteFieldHint } from '../common/SymbolQuoteFieldHint'
import { QuoteMissingBadge } from '../common/QuoteMissingBadge'
import { symbolMissingQuoteData, useQuoteHealth } from '../../context/QuoteHealthContext'
import {
  equityShareCountAbbrev,
  equityShareCountLabel,
  instrumentTypeForHolding,
} from '../../lib/instrumentType'

export type PortfolioEditorPanel = 'cash' | 'positions' | 'growth' | 'all'

type Props = {
  portfolio: SavedPortfolio
  scenarios: SavedScenario[]
  onChange: (patch: Partial<SavedPortfolio>) => void
  displayCurrency?: DisplayCurrency
  usdToChf?: number | null
  /** When set, only that workspace panel is shown (currency lives in parent top bar). */
  panel?: PortfolioEditorPanel
  onDisplayCurrencyChange?: (c: DisplayCurrency) => void
  rateLabel?: string
  fxLoading?: boolean
  onRetryFx?: () => void
  showFxWarning?: boolean
  /** Focus + select portfolio name (after New / Copy). */
  autoFocusName?: boolean
  onNameFocused?: () => void
  /** Budget scenarios for surplus-linked deposits (read-only). */
  incomeCostScenarios?: CashflowScenario[]
  incomeCostLines?: CashflowLine[]
  /** Other portfolios for “copy cash & positions to…” */
  otherPortfolios?: SavedPortfolio[]
  onPropagateToOtherPortfolio?: (id: string, patch: Partial<SavedPortfolio>) => boolean
  /** One shared cash plan for every portfolio */
  sharedCashMode?: boolean
  sharedCashError?: string | null
  /** One shared holdings list for every portfolio */
  sharedPositionsMode?: boolean
  sharedPositionsError?: string | null
  /** From Chart value table → expand, scroll, highlight */
  focusHoldingId?: string | null
  focusOpeningCash?: boolean
  focusGrowthRate?: boolean
  /** Log an executed trade (ledger) for this equity holding. */
  onLogTrade?: (symbol: string, holdingId: string) => void
}

const BASIS_OPTIONS: { id: ValuationBasis | 'easy'; label: string }[] = [
  { id: 'easy', label: 'Easy mcap' },
  { id: 'ps', label: 'P/S' },
  { id: 'pfcf', label: 'P/FCF' },
  { id: 'pe', label: 'P/E' },
]

export function PortfolioHoldingsEditor({
  portfolio,
  scenarios,
  onChange,
  displayCurrency = 'USD',
  usdToChf = null,
  panel = 'all',
  onDisplayCurrencyChange,
  rateLabel,
  fxLoading = false,
  onRetryFx,
  showFxWarning = false,
  autoFocusName = false,
  onNameFocused,
  incomeCostScenarios = [],
  incomeCostLines = [],
  otherPortfolios = [],
  onPropagateToOtherPortfolio,
  sharedCashMode = false,
  sharedCashError = null,
  sharedPositionsMode = false,
  sharedPositionsError = null,
  focusHoldingId = null,
  onLogTrade,
  focusOpeningCash = false,
  focusGrowthRate = false,
}: Props) {
  const { missingSymbols } = useQuoteHealth()
  const showConfig = panel === 'all'
  const showCash = panel === 'all' || panel === 'cash'
  const showGrowth = panel === 'all' || panel === 'growth'
  const showPositions = panel === 'all' || panel === 'positions'
  const currentYear = new Date().getFullYear()
  const depositCtx: DepositResolveContext = {
    incomeCostLines,
    usdToChf,
  }
  /** 'cash' | 'holdings' which panel opened the copy dialog */
  const [propagateMode, setPropagateMode] = useState<'cash' | 'holdings' | null>(null)
  const [propagateIncludeActions, setPropagateIncludeActions] = useState(false)
  const [propagateIds, setPropagateIds] = useState<Record<string, boolean>>({})
  const [propagateMsg, setPropagateMsg] = useState<string | null>(null)
  const [pendingHoldingDelete, setPendingHoldingDelete] = useState<{
    id: string
    label: string
    usage: ReturnType<typeof portfolioHoldingDeleteDetail>
  } | null>(null)
  const [pendingDepositDelete, setPendingDepositDelete] = useState<{
    id: string
    label: string
  } | null>(null)
  const resolvedPortfolio = withResolvedDepositAmounts(portfolio, depositCtx)
  let deposits = getDeposits(portfolio)
  // Ensure opening row exists in UI state (persisted via normalize on update)
  if (!deposits.some((d) => d.isOpening)) {
    deposits = [newOpeningDeposit(getOpeningCash(portfolio), currentYear), ...deposits]
  }
  const resolvedDeposits = getDeposits(resolvedPortfolio)
  const resolvedById = new Map(resolvedDeposits.map((d) => [d.id, d]))
  // Default collapsed so chart/totals stay in view; newly added holdings open.
  const [expanded, setExpanded] = useState<Record<string, boolean>>({})
  /**
   * Display order only — does not rewrite portfolio.holdings storage order.
   * Persisted per portfolio as holdingSort.
   */
  const holdingSort: PortfolioHoldingSort =
    portfolio.holdingSort === 'symbol' || portfolio.holdingSort === 'value'
      ? portfolio.holdingSort
      : 'manual'
  const [showRenameHint, setShowRenameHint] = useState(false)
  const [optionPickerOpen, setOptionPickerOpen] = useState(false)
  const [pickingOptionId, setPickingOptionId] = useState<string | null>(null)
  const nameInputRef = useRef<HTMLInputElement>(null)
  const knownHoldingIdsRef = useRef<Set<string> | null>(null)
  const lastPortfolioIdRef = useRef(portfolio.id)

  function setHoldingSort(next: PortfolioHoldingSort) {
    onChange({ holdingSort: next })
  }

  useEffect(() => {
    if (!autoFocusName) return
    const el = nameInputRef.current
    if (!el) return
    // Defer so the config card is mounted after list selection
    const t = window.setTimeout(() => {
      el.focus()
      el.select()
      setShowRenameHint(true)
      onNameFocused?.()
    }, 50)
    return () => window.clearTimeout(t)
  }, [autoFocusName, portfolio.id, onNameFocused])

  const holdingIds = portfolio.holdings.map((h) => h.id).join('|')
  useEffect(() => {
    if (lastPortfolioIdRef.current !== portfolio.id) {
      lastPortfolioIdRef.current = portfolio.id
      knownHoldingIdsRef.current = null
      setExpanded({})
    }

    const ids = holdingIds ? holdingIds.split('|') : []
    const known = knownHoldingIdsRef.current

    setExpanded((prev) => {
      const next: Record<string, boolean> = {}
      let changed = false
      for (const id of ids) {
        if (id in prev) {
          next[id] = prev[id]
        } else if (known === null) {
          // First sync for this portfolio: keep collapsed
          next[id] = false
          changed = true
        } else if (!known.has(id)) {
          // Newly added holding → expand so user can edit immediately
          next[id] = true
          changed = true
        } else {
          next[id] = false
          changed = true
        }
      }
      for (const id of Object.keys(prev)) {
        if (!(id in next)) changed = true
      }
      return changed ? next : prev
    })

    knownHoldingIdsRef.current = new Set(ids)
  }, [holdingIds, portfolio.id])

  useEffect(() => {
    if (!focusHoldingId || !showPositions) return
    setExpanded((prev) => ({ ...prev, [focusHoldingId]: true }))
    const scroll = () => {
      document
        .querySelector(`[data-portfolio-holding="${focusHoldingId}"]`)
        ?.scrollIntoView({ behavior: 'smooth', block: 'nearest' })
    }
    const t = window.setTimeout(scroll, 80)
    return () => window.clearTimeout(t)
  }, [focusHoldingId, showPositions])

  useEffect(() => {
    if (!focusOpeningCash || !showCash) return
    const scroll = () => {
      document
        .querySelector('[data-portfolio-focus="opening-cash"]')
        ?.scrollIntoView({ behavior: 'smooth', block: 'nearest' })
    }
    const t = window.setTimeout(scroll, 80)
    return () => window.clearTimeout(t)
  }, [focusOpeningCash, showCash])

  useEffect(() => {
    if (!focusGrowthRate || !showGrowth) return
    const scroll = () => {
      const el = document.querySelector(
        '[data-portfolio-focus="growth-rate"]',
      ) as HTMLElement | null
      el?.scrollIntoView({ behavior: 'smooth', block: 'nearest' })
      el?.focus()
    }
    const t = window.setTimeout(scroll, 80)
    return () => window.clearTimeout(t)
  }, [focusGrowthRate, showGrowth])

  const availableSymbols = [...new Set(scenarios.map((s) => s.symbol))].sort()
  const projectionOptions = [...scenarios].sort(
    (a, b) => a.symbol.localeCompare(b.symbol) || a.name.localeCompare(b.name),
  )
  const allActions = getActions(portfolio)

  function holdingCurrentValue(h: PortfolioHolding): number | null {
    const linked =
      h.scenarioId != null && !h.manualOnly
        ? (scenarios.find((s) => s.id === h.scenarioId) ?? null)
        : null
    return holdingLiveValue(h, linked)
  }

  const sortedHoldings = useMemo(() => {
    const list = portfolio.holdings.slice()
    if (holdingSort === 'manual' || list.length < 2) return list

    if (holdingSort === 'symbol') {
      list.sort((a, b) =>
        (a.symbol || '—').localeCompare(b.symbol || '—', undefined, {
          sensitivity: 'base',
          numeric: true,
        }),
      )
      return list
    }

    // value: high → low; missing price/value last, then by symbol
    list.sort((a, b) => {
      const va = holdingCurrentValue(a)
      const vb = holdingCurrentValue(b)
      if (va == null && vb == null) {
        return (a.symbol || '').localeCompare(b.symbol || '', undefined, {
          sensitivity: 'base',
        })
      }
      if (va == null) return 1
      if (vb == null) return -1
      if (vb !== va) return vb - va
      return (a.symbol || '').localeCompare(b.symbol || '', undefined, {
        sensitivity: 'base',
      })
    })
    return list
    // scenarios used via holdingCurrentValue for prices
    // eslint-disable-next-line react-hooks/exhaustive-deps -- scenarios identity + holdings
  }, [portfolio.holdings, holdingSort, scenarios])

  function toggleExpand(id: string) {
    setExpanded((prev) => ({ ...prev, [id]: !prev[id] }))
  }

  function collapseAll() {
    const next: Record<string, boolean> = {}
    for (const h of portfolio.holdings) next[h.id] = false
    setExpanded(next)
  }

  function expandAll() {
    const next: Record<string, boolean> = {}
    for (const h of portfolio.holdings) next[h.id] = true
    setExpanded(next)
  }

  function updateHolding(id: string, patch: Partial<PortfolioHolding>) {
    onChange({
      holdings: portfolio.holdings.map((h) => (h.id === id ? { ...h, ...patch } : h)),
    })
  }

  function confirmRemoveHolding(id: string) {
    const h = portfolio.holdings.find((x) => x.id === id)
    if (!h) return
    const sc = h.scenarioId ? scenarios.find((s) => s.id === h.scenarioId) : undefined
    const actionCount = allActions.filter((a) => a.holdingId === id).length
    setPendingHoldingDelete({
      id,
      label: holdingDisplayName(h),
      usage: portfolioHoldingDeleteDetail(
        { symbol: h.symbol, scenarioId: h.scenarioId },
        sc,
        actionCount,
      ),
    })
  }

  function removeHolding(id: string) {
    onChange({
      holdings: portfolio.holdings.filter((h) => h.id !== id),
      actions: allActions.filter((a) => a.holdingId !== id),
    })
  }

  function scenariosForSymbol(symbol: string) {
    const s = symbol.toUpperCase()
    return scenarios.filter((sc) => sc.symbol === s)
  }

  function addFromProjection(scenarioId: string) {
    if (!scenarioId) return
    const sc = scenarios.find((s) => s.id === scenarioId)
    if (!sc) return
    onChange({
      holdings: [
        ...portfolio.holdings,
        { ...newHolding(sc.symbol), scenarioId: sc.id },
      ],
    })
  }

  function addBlankHolding() {
    const symbol = availableSymbols[0] ?? ''
    const match = symbol ? scenarios.find((s) => s.symbol === symbol) : null
    onChange({
      holdings: [
        ...portfolio.holdings,
        { ...newHolding(symbol), scenarioId: match?.id ?? null },
      ],
    })
  }

  function addManualPosition() {
    onChange({
      holdings: [...portfolio.holdings, newManualHolding('Manual position')],
    })
  }

  function addOptionContract(contract: OptionContract, premium: number | null) {
    const row = newOptionHolding(contract, premium, 1)
    onChange({ holdings: [...portfolio.holdings, row] })
    setOptionPickerOpen(false)
    setExpanded((prev) => ({ ...prev, [row.id]: true }))
  }

  function holdingKind(h: PortfolioHolding): 'stock' | 'option' | 'manual' {
    if (h.option || pickingOptionId === h.id) return 'option'
    if (h.manualOnly) return 'manual'
    return 'stock'
  }

  function setHoldingKind(h: PortfolioHolding, kind: 'stock' | 'option' | 'manual') {
    if (kind === 'stock') {
      setPickingOptionId((id) => (id === h.id ? null : id))
      const symbol = h.option?.underlying ?? h.symbol
      const match = scenarios.find((s) => s.symbol === symbol) ?? null
      updateHolding(h.id, {
        manualOnly: false,
        option: undefined,
        symbol,
        scenarioId: match?.id ?? null,
      })
      return
    }
    if (kind === 'manual') {
      setPickingOptionId((id) => (id === h.id ? null : id))
      updateHolding(h.id, {
        manualOnly: true,
        option: undefined,
        scenarioId: null,
      })
      return
    }
    if (h.option) {
      setPickingOptionId((id) => (id === h.id ? null : id))
      return
    }
    setPickingOptionId(h.id)
    updateHolding(h.id, {
      manualOnly: true,
      scenarioId: null,
    })
  }

  function applyOptionToHolding(
    holdingId: string,
    contract: OptionContract,
    premium: number | null,
  ) {
    setPickingOptionId((id) => (id === holdingId ? null : id))
    updateHolding(holdingId, {
      symbol: contract.occSymbol,
      label: optionLabel(contract),
      scenarioId: null,
      basis: 'easy',
      manualOnly: true,
      manualCurrentPrice: premium,
      option: { ...contract, multiplier: contract.multiplier || 100 },
    })
  }

  function fmt(usd: number | null | undefined) {
    if (usd == null || !Number.isFinite(usd)) return formatMoney(usd, displayCurrency)
    return formatMoney(toDisplay(usd, displayCurrency, usdToChf), displayCurrency)
  }

  function fmtPx(usd: number | null | undefined) {
    if (usd == null || !Number.isFinite(usd)) return formatPrice(usd, displayCurrency)
    return formatPrice(toDisplay(usd, displayCurrency, usdToChf), displayCurrency)
  }

  /** Parse user money typed in display currency → USD book amount. */
  function parseBook(raw: string, allowNegative = false): number | null {
    const v = parseMoney(raw)
    if (v == null || !Number.isFinite(v)) return null
    if (!allowNegative && v < 0) return null
    return fromDisplay(v, displayCurrency, usdToChf)
  }

  function setOverride(holding: PortfolioHolding, year: number, raw: string) {
    const trimmed = raw.trim()
    const rest = holding.yearOverrides.filter((o) => o.year !== year)
    if (!trimmed) {
      updateHolding(holding.id, { yearOverrides: rest })
      return
    }
    const value = parseBook(trimmed, holding.manualOnly === true)
    if (value == null) return
    updateHolding(holding.id, {
      yearOverrides: [...rest, { year, valueDollars: value }].sort((a, b) => a.year - b.year),
    })
  }

  function requestRemoveDeposit(id: string) {
    const target = deposits.find((d) => d.id === id)
    if (target?.isOpening) return
    const label =
      target?.source === 'surplus'
        ? `Surplus deposit (${target.year})`
        : `Cash deposit (${target?.year ?? '?'})`
    setPendingDepositDelete({ id, label })
  }

  function removeDeposit(id: string) {
    const target = deposits.find((d) => d.id === id)
    if (target?.isOpening) return
    onChange({ deposits: deposits.filter((d) => d.id !== id), currentCash: 0 })
  }

  function addDeposit() {
    const planned = deposits.filter((d) => !d.isOpening)
    const last = planned.length
      ? Math.max(...planned.map((d) => d.year), currentYear)
      : currentYear
    onChange({
      deposits: [
        ...deposits,
        newDeposit(last + (planned.some((d) => d.year === last) ? 1 : 0), 0),
      ],
      currentCash: 0,
    })
  }

  const bookPortfolio = {
    ...resolvedPortfolio,
    deposits: deposits.map((d) => {
      const resolved = resolvedById.get(d.id)
      return resolved ? { ...d, amount: resolved.amount } : d
    }),
    perpetualYearlyDeposit: resolvedPortfolio.perpetualYearlyDeposit,
    currentCash: 0,
  }
  const openingCashSummary = openingCashDisplay(portfolio, displayCurrency, usdToChf)
  const totalDeposited = bookPortfolio.deposits.reduce(
    (s, d) => s + (d.amount > 0 ? d.amount : 0),
    0,
  )
  const cashNow = cashForYear(bookPortfolio, currentYear)
  const duplicateSurplusDeposits = duplicateSurplusDepositKeys({ ...portfolio, deposits })
  const depositThisYear = depositInYear(bookPortfolio, currentYear)
  const lastExplicitYear = lastExplicitDepositYear(
    { ...portfolio, deposits },
    currentYear,
  )
  const perpetual = portfolio.perpetualYearlyDeposit ?? null
  const perpetualResolvedUsd = resolvePerpetualYearlyAmount(
    perpetual,
    depositCtx,
  )
  const growthPercent = portfolio.perpetualGrowthPercent ?? 0

  function updatePerpetual(patch: Partial<PerpetualYearlyDeposit> | null) {
    if (patch === null) {
      onChange({ perpetualYearlyDeposit: null })
      return
    }
    const base: PerpetualYearlyDeposit = perpetual ?? {
      amount: 0,
      source: 'fixed',
    }
    onChange({
      perpetualYearlyDeposit: {
        ...base,
        ...patch,
      },
    })
  }

  function openPropagate(mode: 'cash' | 'holdings') {
    const init: Record<string, boolean> = {}
    for (const p of otherPortfolios) init[p.id] = true
    setPropagateIds(init)
    setPropagateIncludeActions(false)
    setPropagateMsg(null)
    setPropagateMode(mode)
  }

  function applyPropagate() {
    if (!onPropagateToOtherPortfolio || !propagateMode) return
    const fields: PropagatePortfolioFields =
      propagateMode === 'cash'
        ? { cash: true }
        : { holdings: true, actions: propagateIncludeActions }
    const targets = otherPortfolios.filter((p) => propagateIds[p.id])
    if (targets.length === 0) {
      setPropagateMsg('Select at least one portfolio.')
      return
    }
    let n = 0
    for (const t of targets) {
      const next = applyPortfolioValuesToTarget(portfolio, t, fields)
      if (
        onPropagateToOtherPortfolio(t.id, {
          deposits: next.deposits,
          perpetualYearlyDeposit: next.perpetualYearlyDeposit,
          holdings: next.holdings,
          actions: next.actions,
          currentCash: 0,
        })
      ) {
        n += 1
      }
    }
    const what =
      propagateMode === 'cash'
        ? 'cash'
        : propagateIncludeActions
          ? 'positions & actions'
          : 'positions'
    setPropagateMsg(`Copied ${what} to ${n} portfolio${n === 1 ? '' : 's'}.`)
    setPropagateMode(null)
  }

  function renderPropagateDialog() {
    if (!propagateMode || otherPortfolios.length === 0 || !onPropagateToOtherPortfolio) return null
    const isCash = propagateMode === 'cash'
    return (
      <div className="space-y-3 rounded-lg border border-emerald-500/30 bg-emerald-500/10 p-3">
        <div className="flex items-start justify-between gap-2">
          <div>
            <h4 className="text-sm font-semibold text-white/90">
              {isCash ? 'Copy cash to other portfolios' : 'Copy positions'}
            </h4>
            <p className="text-[11px] text-white/45">
              {isCash
                ? 'Overwrite opening cash, planned deposits, and perpetual yearly deposit on the selected portfolios.'
                : 'Overwrite matching symbols and add this portfolio’s stocks, options, and manuals that the target does not have.'}
            </p>
          </div>
          <button
            type="button"
            className="btn-ghost !py-1 !text-xs"
            onClick={() => setPropagateMode(null)}
          >
            Cancel
          </button>
        </div>
        {!isCash && (
          <label className="inline-flex items-center gap-2 text-sm text-white/80">
            <input
              type="checkbox"
              checked={propagateIncludeActions}
              onChange={(e) => setPropagateIncludeActions(e.target.checked)}
            />
            Also copy buy/sell actions for those tickers
          </label>
        )}
        <div className="max-h-40 space-y-1 overflow-y-auto rounded-md border border-white/10 bg-black/20 p-2">
          <div className="mb-1 flex gap-2">
            <button
              type="button"
              className="text-[11px] text-emerald-400/90 hover:underline"
              onClick={() => {
                const all: Record<string, boolean> = {}
                for (const p of otherPortfolios) all[p.id] = true
                setPropagateIds(all)
              }}
            >
              Select all
            </button>
            <button
              type="button"
              className="text-[11px] text-white/45 hover:underline"
              onClick={() => setPropagateIds({})}
            >
              None
            </button>
          </div>
          {otherPortfolios.map((p) => (
            <label
              key={p.id}
              className="flex cursor-pointer items-center gap-2 rounded px-1 py-0.5 text-sm text-white/80 hover:bg-white/5"
            >
              <input
                type="checkbox"
                checked={!!propagateIds[p.id]}
                onChange={(e) =>
                  setPropagateIds((prev) => ({ ...prev, [p.id]: e.target.checked }))
                }
              />
              <span className="truncate">{p.name}</span>
            </label>
          ))}
        </div>
        <button type="button" className="btn-primary !py-1.5 !text-xs" onClick={applyPropagate}>
          Apply to selected
        </button>
      </div>
    )
  }

  return (
    <div className="space-y-5">
      {showConfig && (
        <div className="space-y-3">
          <h3 className="section-title">Configuration</h3>
          <div className="grid gap-3 sm:grid-cols-2">
            <div>
              <label className="label">Portfolio name</label>
              <input
                ref={nameInputRef}
                className="input"
                value={portfolio.name}
                onChange={(e) => onChange({ name: e.target.value })}
                onBlur={() => setShowRenameHint(false)}
                aria-describedby={showRenameHint ? 'portfolio-rename-hint' : undefined}
              />
              {showRenameHint && (
                <p
                  id="portfolio-rename-hint"
                  className="mt-1 text-[11px] font-medium text-emerald-400/80"
                >
                  Rename this portfolio — type a new name, then press Tab
                </p>
              )}
            </div>
            <div>
              <label className="label">Display currency</label>
              <div className="flex flex-wrap items-center gap-2">
                <div
                  className="inline-flex gap-1 border-b border-white/10"
                  role="group"
                  aria-label="Display currency"
                >
                  {(['USD', 'CHF'] as const).map((c) => (
                    <button
                      key={c}
                      type="button"
                      onClick={() => onDisplayCurrencyChange?.(c)}
                      className={`-mb-px border-b-2 px-2.5 py-1 text-xs font-medium transition ${
                        displayCurrency === c
                          ? 'border-emerald-400 text-white'
                          : 'border-transparent text-white/50 hover:text-white/80'
                      }`}
                    >
                      {c === 'USD' ? 'USD' : 'CHF'}
                    </button>
                  ))}
                </div>
                {displayCurrency === 'CHF' && usdToChf == null && onRetryFx && (
                  <button
                    type="button"
                    className="btn-ghost !px-2 !py-1 !text-[11px]"
                    onClick={onRetryFx}
                    disabled={fxLoading}
                  >
                    Retry rate
                  </button>
                )}
              </div>
              {rateLabel && (
                <p className="mt-1 text-[11px] text-white/40">{rateLabel}</p>
              )}
              {showFxWarning && (
                <p className="mt-1 text-[11px] text-amber-300/90">
                  Showing USD until a live CHF rate is available.
                </p>
              )}
            </div>
          </div>
        </div>
      )}

      {showCash && (
      <div className="space-y-3">
        {sharedCashMode ? (
          <p className="text-[11px] text-white/40">
            Same cash plan for every portfolio.
          </p>
        ) : null}
        {sharedCashError ? (
          <p className="text-[11px] text-amber-300/90">{sharedCashError}</p>
        ) : null}
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-1.5">
            <h3 className="section-title text-sky-300/90">Cash & deposits</h3>
            <FeatureGuideButton id="portfolio.cash" />
          </div>
          <div className="flex flex-wrap gap-1">
            {otherPortfolios.length > 0 && onPropagateToOtherPortfolio && !sharedCashMode && (
              <button
                type="button"
                className="btn-ghost !py-1 !text-xs"
                onClick={() => openPropagate('cash')}
                title="Copy opening cash, deposits, and perpetual yearly deposit to other portfolios"
              >
                Copy cash…
              </button>
            )}
            <button type="button" className="btn-ghost !py-1 !text-xs" onClick={addDeposit}>
              + Deposit
            </button>
          </div>
        </div>

        {propagateMsg && propagateMode === null && (
          <p className="text-[11px] text-emerald-400/90">{propagateMsg}</p>
        )}
        {duplicateSurplusDeposits.length > 0 ? (
          <p className="text-[11px] leading-snug text-amber-300/90">
            Multiple <strong className="font-medium text-amber-100/95">% surplus</strong> rows share
            the same year and Budget scenario — cash math may count that inflow twice. Remove or
            merge duplicates.
          </p>
        ) : null}
        {propagateMode === 'cash' && renderPropagateDialog()}

        <div className="hidden grid-cols-[10rem_6.5rem_minmax(0,1fr)_auto_auto] gap-2 px-0.5 text-[10px] uppercase tracking-wider text-white/40 sm:grid">
          <span>Year · Mo</span>
          <span>Source</span>
          <span>Plan · already deposited · remaining</span>
          <span className="text-right">Cash after</span>
          <span />
        </div>

        {deposits.map((d) => (
          <DepositRow
            key={d.id}
            deposit={d}
            resolvedAmount={
              resolvedById.get(d.id)?.amount ?? resolveDepositAmount(d, depositCtx)
            }
            minYear={currentYear}
            cashAfter={cashForYear(bookPortfolio, d.year)}
            canRemove={!d.isOpening}
            isOpening={!!d.isOpening}
            highlighted={focusOpeningCash && !!d.isOpening}
            displayCurrency={displayCurrency}
            usdToChf={usdToChf}
            incomeCostScenarios={incomeCostScenarios}
            incomeCostLines={incomeCostLines}
            onCommit={(patch) => {
              const next = deposits.map((x) =>
                x.id === d.id
                  ? {
                      ...x,
                      ...patch,
                      isOpening: d.isOpening,
                      year: d.isOpening ? currentYear : (patch.year ?? x.year),
                    }
                  : x,
              )
              onChange({ deposits: next, currentCash: 0 })
            }}
            onRemove={() => requestRemoveDeposit(d.id)}
          />
        ))}

        <PerpetualDepositRow
          perpetual={perpetual}
          lastExplicitYear={lastExplicitYear}
          resolvedUsd={perpetualResolvedUsd}
          displayCurrency={displayCurrency}
          usdToChf={usdToChf}
          incomeCostScenarios={incomeCostScenarios}
          incomeCostLines={incomeCostLines}
          onChange={updatePerpetual}
        />

        <div className="space-y-1 border-t border-white/5 pt-2 text-xs text-white/40">
          <p>
            Current cash:{' '}
            <span className="font-medium text-white/75">
              {formatMoney(openingCashSummary, displayCurrency)}
            </span>
            {depositThisYear > 0 && (
              <>
                {' '}
                · Extra deposit in {currentYear}:{' '}
                <span className="font-medium text-white/75">{fmt(depositThisYear)}</span>
              </>
            )}
          </p>
          <p>
            Cash after {currentYear}:{' '}
            <span className="font-medium text-emerald-400/90">{fmt(cashNow)}</span>
            {' · '}
            Explicit deposits total:{' '}
            <span className="font-medium text-white/70">{fmt(totalDeposited)}</span>
            {perpetualResolvedUsd > 0 && (
              <>
                {' · '}
                +{fmt(perpetualResolvedUsd)}/yr after {lastExplicitYear}
              </>
            )}
          </p>
          {(deposits.some((d) => d.source === 'surplus') ||
            perpetual?.source === 'surplus') &&
            usdToChf == null && (
            <p className="text-amber-300/90">
              Surplus deposits need a USD/CHF rate to convert Budget net (CHF) into portfolio cash.
            </p>
          )}
        </div>
      </div>
      )}

      {showGrowth && (
        <div className="space-y-3">
          <div className="flex items-center gap-1.5">
            <h3 className="section-title text-violet-300/90">
              Perpetual growth after last projection
            </h3>
            <FeatureGuideButton id="portfolio.growth" />
</div>
          <div className="flex flex-wrap items-center gap-3">
            <div className="relative w-28">
              <input
                data-portfolio-focus="growth-rate"
                className={`input !py-2 !pr-7 !text-sm tabular-nums ${
                  focusGrowthRate ? 'ring-1 ring-amber-400/50 bg-amber-500/10' : ''
                }`}
                type="text"
                inputMode="decimal"
                value={
                  growthPercent != null && growthPercent !== 0
                    ? String(growthPercent)
                    : ''
                }
                placeholder="0"
                onChange={(e) => {
                  const raw = e.target.value.trim().replace(/%/g, '')
                  if (raw === '' || raw === '-') {
                    onChange({ perpetualGrowthPercent: null })
                    return
                  }
                  const n = Number(raw)
                  onChange({
                    perpetualGrowthPercent: Number.isFinite(n) ? n : null,
                  })
                }}
              />
              <span className="pointer-events-none absolute right-2.5 top-1/2 -translate-y-1/2 text-xs text-white/35">
                %
              </span>
            </div>
            <span className="text-xs text-white/45">per year on whole portfolio total</span>
          </div>
        </div>
      )}

      {showPositions && (
      <>
      {sharedPositionsMode ? (
        <p className="text-[11px] text-white/40">
          Same positions for every portfolio. Planned buy/sell actions stay on each book.
        </p>
      ) : null}
      {sharedPositionsError ? (
        <p className="text-[11px] text-amber-300/90">{sharedPositionsError}</p>
      ) : null}
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex flex-wrap items-center gap-2">
          <h3 className="section-title text-amber-300/90">Holdings</h3>
          <FeatureGuideButton id="portfolio.positions" />
          {portfolio.holdings.length > 0 && (
            <div className="flex flex-wrap items-center gap-2">
              <div
                className="inline-flex gap-0.5"
                role="group"
                aria-label="Sort holdings"
              >
                {(
                  [
                    { id: 'manual' as const, label: 'As added' },
                    { id: 'symbol' as const, label: 'A–Z' },
                    { id: 'value' as const, label: 'By value' },
                  ] as const
                ).map((opt) => (
                  <button
                    key={opt.id}
                    type="button"
                    className={`rounded px-2 py-0.5 text-[11px] font-medium transition ${
                      holdingSort === opt.id
                        ? 'text-white'
                        : 'text-white/40 hover:text-white/70'
                    }`}
                    onClick={() => setHoldingSort(opt.id)}
                    aria-pressed={holdingSort === opt.id}
                  >
                    {opt.label}
                  </button>
                ))}
              </div>
              <span className="text-white/15" aria-hidden>
                |
              </span>
              <button
                type="button"
                className="text-[11px] text-white/40 hover:text-white/70"
                onClick={collapseAll}
              >
                Collapse
              </button>
              <button
                type="button"
                className="text-[11px] text-white/40 hover:text-white/70"
                onClick={expandAll}
              >
                Expand
              </button>
            </div>
          )}
        </div>
        <div className="flex flex-wrap items-center gap-2">
          {otherPortfolios.length > 0 &&
            onPropagateToOtherPortfolio &&
            !sharedPositionsMode && (
            <button
              type="button"
              className="btn-ghost !py-1.5 !text-xs"
              onClick={() => openPropagate('holdings')}
              title="Copy stocks, options, and manuals (and optionally buy/sell actions) to other portfolios"
            >
              Copy positions…
            </button>
          )}
          {projectionOptions.length > 0 ? (
            <select
              className="select-compact"
              defaultValue=""
              key={`add-proj-${portfolio.holdings.length}`}
              aria-label="Add holding from saved projections"
              onChange={(e) => {
                addFromProjection(e.target.value)
                e.target.value = ''
              }}
            >
              <option value="" disabled>
                + Add from projections…
              </option>
              {projectionOptions.map((sc) => (
                <option key={sc.id} value={sc.id}>
                  {sc.symbol} · {sc.name}
                  {sc.companyName ? ` (${sc.companyName})` : ''}
                </option>
              ))}
            </select>
          ) : (
            <span className="text-xs text-white/40">Save projections first to pick tickers</span>
          )}
          <button type="button" className="btn-ghost !py-1.5 !text-xs" onClick={addBlankHolding}>
            + Empty holding
          </button>
          <button
            type="button"
            className="btn-ghost !py-1.5 !text-xs"
            onClick={() => setOptionPickerOpen((v) => !v)}
            title="Pick a listed option; premium stays live"
          >
            + Option
          </button>
          <button
            type="button"
            className="btn-ghost !py-1.5 !text-xs"
            onClick={addManualPosition}
            title="Any instrument without a live quote"
          >
            + Manual
          </button>
        </div>
      </div>
      {optionPickerOpen && showPositions ? (
        <PortfolioOptionPicker
          scenarios={scenarios}
          onAdd={addOptionContract}
          onClose={() => setOptionPickerOpen(false)}
        />
      ) : null}

      {propagateMsg && propagateMode === null && showPositions && !showCash && (
        <p className="text-[11px] text-emerald-400/90">{propagateMsg}</p>
      )}
      {propagateMode === 'holdings' && renderPropagateDialog()}

      {portfolio.holdings.length === 0 && (
        <p className="text-sm text-white/40">
          Add from saved projections (stocks), <span className="text-white/60">+ Option</span> for
          listed contracts with live premiums, or <span className="text-white/60">+ Manual</span>{' '}
          for anything without a quote.
        </p>
      )}

      {scenarios.length === 0 && showPositions && (
        <p className="text-xs text-white/45">
          No saved stock projections yet — you can still add manual / option positions.
        </p>
      )}

      <div className="divide-y divide-white/[0.06]" key={`holdings-${holdingSort}`}>
        {sortedHoldings.map((h) => {
          const symbolScenarios = scenariosForSymbol(h.symbol)
          const linked =
            h.scenarioId != null && !h.manualOnly
              ? (scenarios.find((s) => s.id === h.scenarioId) ?? null)
              : null
          const currentPrice = resolveCurrentPrice(h, linked)
          const currentValue = holdingCurrentValue(h)

          const symbolOptions = [...availableSymbols]
          if (h.symbol && !symbolOptions.includes(h.symbol)) {
            symbolOptions.push(h.symbol)
            symbolOptions.sort()
          }

          const isOpen = expanded[h.id] ?? false
          const isOption = h.option != null
          const expired = isOption && optionIsExpired(h.option!.expiration)
          const scenarioName = isOption
            ? expired
              ? 'Option · expired'
              : 'Option'
            : h.manualOnly
              ? 'Manual'
              : linked?.name ?? (h.scenarioId ? 'Missing scenario' : 'Manual')
          const holdingActions = allActions.filter((a) => a.holdingId === h.id)
          const actionCount = holdingActions.length
          const displayName = holdingDisplayName(h)
          const holdingInstrumentType =
            !h.manualOnly && !isOption
              ? instrumentTypeForHolding(linked, symbolScenarios)
              : null
          const shareCountLabel =
            !h.manualOnly && !isOption
              ? equityShareCountLabel(holdingInstrumentType, h.symbol)
              : null
          const shareCountAbbrev =
            !h.manualOnly && !isOption
              ? equityShareCountAbbrev(holdingInstrumentType, h.symbol)
              : null

          const holdingHighlighted = focusHoldingId === h.id

          return (
            <div
              key={h.id}
              data-portfolio-holding={h.id}
              className={`py-2 first:pt-0 last:pb-0 ${
                holdingHighlighted ? 'rounded-lg bg-amber-500/10 ring-1 ring-inset ring-amber-400/50' : ''
              }`}
            >
              <div className="flex items-start gap-2">
                <button
                  type="button"
                  onClick={() => toggleExpand(h.id)}
                  className="flex min-w-0 flex-1 items-start gap-2 rounded-lg py-1 text-left transition hover:bg-white/[0.03]"
                  aria-expanded={isOpen}
                >
                  <span
                    className={`mt-0.5 inline-flex h-5 w-5 shrink-0 items-center justify-center text-[10px] text-white/40 transition-transform ${
                      isOpen ? 'rotate-90' : ''
                    }`}
                    aria-hidden
                  >
                    ▸
                  </span>
                  <div className="min-w-0 flex-1">
                    <div className="flex flex-wrap items-baseline gap-x-2 gap-y-0.5">
                      <span className="text-sm font-semibold text-white/90">
                        {displayName}
                      </span>
                      {!h.manualOnly &&
                      !isOption &&
                      symbolMissingQuoteData(missingSymbols, h.symbol) ? (
                        <QuoteMissingBadge symbol={h.symbol} />
                      ) : null}
                      <span className="text-xs text-white/40">{scenarioName}</span>
                      {h.sharesHeld !== 0 && (
                        <span className="text-xs tabular-nums text-white/50">
                          {h.sharesHeld.toLocaleString(undefined, {
                            maximumFractionDigits: 4,
                          })}{' '}
                          {isOption ? 'contracts' : h.manualOnly ? 'units' : shareCountAbbrev ?? 'sh'}
                        </span>
                      )}
                      {currentValue != null && (
                        <span className="text-xs font-medium tabular-nums text-emerald-400/90">
                          {fmt(currentValue)}
                        </span>
                      )}
                      {actionCount > 0 && (
                        <span className="rounded-full bg-sky-500/15 px-1.5 py-0.5 text-[10px] font-medium text-sky-300/90">
                          {actionCount} action{actionCount === 1 ? '' : 's'}
                        </span>
                      )}
                    </div>
                    {!isOpen && (
                      <p className="mt-0.5 text-[11px] text-white/35">
                        {isOption
                          ? currentPrice != null
                            ? `@ ${fmtPx(currentPrice)} ×100${expired ? ' · expired' : ' · live'}`
                            : expired
                              ? 'Expired · last mark kept'
                              : 'Live option · waiting for quote'
                          : h.manualOnly
                            ? currentValue != null
                              ? `Mark ${fmt(currentValue)} · no projection`
                              : 'Set qty + unit price or year values'
                            : currentPrice != null
                              ? `@ ${fmtPx(currentPrice)} · ${h.basis.toUpperCase()}`
                              : 'Expand to edit'}
                        {actionCount > 0
                          ? ` · ${holdingActions
                              .map(
                                (a) =>
                                  `${a.type === 'buy' ? 'Buy' : 'Sell'} ${a.shares || '?'}@${a.year}`,
                              )
                              .join(', ')}`
                          : ''}
                      </p>
                    )}
                  </div>
                </button>
                <button
                  type="button"
                  className="shrink-0 px-1.5 py-1 text-xs text-white/35 hover:text-red-300"
                  onClick={() => confirmRemoveHolding(h.id)}
                >
                  Remove
                </button>
              </div>

              {isOpen && (
                <div className="space-y-3 pb-2 pl-7 pt-2">
                  {!isOption && onLogTrade && h.symbol.trim() ? (
                    <button
                      type="button"
                      className="btn-ghost !py-1 !text-[11px]"
                      onClick={() => onLogTrade(h.symbol.trim().toUpperCase(), h.id)}
                    >
                      Log trade
                    </button>
                  ) : null}
                  <div className="grid max-w-xs gap-1">
                    <label className="label">Type</label>
                    <select
                      className="input"
                      value={holdingKind(h)}
                      aria-label="Position type"
                      onChange={(e) =>
                        setHoldingKind(h, e.target.value as 'stock' | 'option' | 'manual')
                      }
                    >
                      <option value="stock">Stock</option>
                      <option value="option">Option</option>
                      <option value="manual">Manual</option>
                    </select>
                  </div>

                  {(holdingKind(h) === 'option' && !h.option) || pickingOptionId === h.id ? (
                    <PortfolioOptionPicker
                      scenarios={scenarios}
                      onAdd={(contract, premium) =>
                        applyOptionToHolding(h.id, contract, premium)
                      }
                      onClose={() => setHoldingKind(h, 'manual')}
                    />
                  ) : null}

                  {h.manualOnly && !(holdingKind(h) === 'option' && !h.option) ? (
                    <>
                      <div className="flex flex-wrap items-center gap-1.5">
                        <span className="text-[11px] text-amber-200/70">
                          {isOption ? 'Listed option' : 'Manual position'}
                        </span>
                        {expired ? (
                          <span className="rounded-full bg-white/10 px-1.5 py-0.5 text-[10px] text-white/55">
                            Expired
                          </span>
                        ) : null}
</div>
                      <div className="grid flex-1 gap-3 sm:grid-cols-2 lg:grid-cols-3">
                        <div className="sm:col-span-2 lg:col-span-1">
                          <label className="label">Name / label</label>
                          <input
                            className="input"
                            value={h.label ?? ''}
                            placeholder="e.g. AAPL Dec26 180C"
                            onChange={(e) =>
                              updateHolding(h.id, {
                                label: e.target.value,
                                symbol: isOption
                                  ? h.symbol
                                  : e.target.value
                                      .trim()
                                      .toUpperCase()
                                      .replace(/[^A-Z0-9]/g, '')
                                      .slice(0, 16) || h.symbol,
                              })
                            }
                          />
                          {isOption ? (
                            <p className="mt-1 text-[11px] text-white/35">{h.option!.occSymbol}</p>
                          ) : null}
                        </div>
                        <div>
                          <label className="label">
                            {isOption ? 'Contracts (×100)' : 'Quantity (contracts / units)'}
                          </label>
                          <SignedQtyInput
                            value={h.sharesHeld}
                            placeholder={isOption ? 'e.g. 2 or -2 (short)' : 'e.g. 10 or -5'}
                            onCommit={(v) => updateHolding(h.id, { sharesHeld: v })}
                          />
                          {isOption ? (
                            <p className="mt-1 text-[11px] text-white/35">
                              Negative = short / sold. −2 × premium × 100.
                            </p>
                          ) : null}
                        </div>
                        <div>
                          <label className="label">
                            {isOption
                              ? `Premium (${displayCurrency})${expired ? ' · last' : ' · live'}`
                              : `Unit mark (${displayCurrency})`}
                          </label>
                          <input
                            className="input"
                            type="text"
                            placeholder="e.g. 5.50 or -2"
                            readOnly={isOption && !expired}
                            defaultValue={
                              h.manualCurrentPrice != null
                                ? String(
                                    roundInput(
                                      toDisplay(
                                        h.manualCurrentPrice,
                                        displayCurrency,
                                        usdToChf,
                                      ),
                                    ),
                                  )
                                : ''
                            }
                            key={`px-m-${h.id}-${h.manualCurrentPrice}-${displayCurrency}-${usdToChf ?? 0}`}
                            onBlur={(e) => {
                              if (isOption && !expired) return
                              const raw = e.target.value.trim()
                              if (!raw) {
                                updateHolding(h.id, { manualCurrentPrice: null })
                                return
                              }
                              const book = parseBook(raw, true)
                              updateHolding(h.id, {
                                manualCurrentPrice:
                                  book != null && Number.isFinite(book) ? book : null,
                              })
                            }}
                          />
                          <p className="mt-1 text-[11px] text-white/35">
                            {currentValue != null
                              ? isOption
                                ? `Now = contracts × premium × 100 = ${fmt(currentValue)}`
                                : `Now = qty × mark = ${fmt(currentValue)}`
                              : isOption
                                ? 'Waiting for live premium'
                                : 'Or set absolute $ by year below'}
                          </p>
                        </div>
                      </div>
                    </>
                  ) : (
                    <div className="flex flex-wrap items-start justify-between gap-2">
                      <div className="grid flex-1 gap-3 sm:grid-cols-2 lg:grid-cols-4">
                        <div>
                          <label className="label">Ticker</label>
                          {symbolOptions.length > 0 ? (
                            <select
                              className="input"
                              value={h.symbol}
                              onChange={(e) => {
                                const symbol = e.target.value.toUpperCase()
                                const match = scenarios.find((s) => s.symbol === symbol)
                                updateHolding(h.id, {
                                  symbol,
                                  scenarioId:
                                    h.scenarioId &&
                                    scenarios.some(
                                      (s) => s.id === h.scenarioId && s.symbol === symbol,
                                    )
                                      ? h.scenarioId
                                      : (match?.id ?? null),
                                })
                              }}
                            >
                              <option value="" disabled>
                                Select ticker…
                              </option>
                              {symbolOptions.map((s) => {
                                const count = scenarios.filter((sc) => sc.symbol === s).length
                                return (
                                  <option key={s} value={s}>
                                    {s}
                                    {count > 0
                                      ? ` (${count} projection${count === 1 ? '' : 's'})`
                                      : ''}
                                  </option>
                                )
                              })}
                            </select>
                          ) : (
                            <input
                              className="input uppercase"
                              value={h.symbol}
                              onChange={(e) =>
                                updateHolding(h.id, {
                                  symbol: e.target.value.toUpperCase(),
                                })
                              }
                              placeholder="AAPL"
                            />
                          )}
                          {!h.manualOnly && !isOption && h.symbol.trim() ? (
                            <SymbolQuoteFieldHint symbol={h.symbol} />
                          ) : null}
                        </div>
                        <div>
                          <label className="label">
                            {shareCountLabel ? `${shareCountLabel} held` : 'Shares held'}
                          </label>
                          <SignedQtyInput
                            value={h.sharesHeld}
                            min={0}
                            placeholder="e.g. 100"
                            onCommit={(v) => updateHolding(h.id, { sharesHeld: v })}
                          />
                          <p className="mt-1 text-[11px] text-white/35">
                            {currentPrice != null
                              ? `× ${fmtPx(currentPrice)} = ${fmt(currentValue)}`
                              : "Set current price to compute today's value"}
                          </p>
                        </div>
                        <div>
                          <label className="label">Saved projection</label>
                          <select
                            className="input"
                            value={h.scenarioId ?? ''}
                            onChange={(e) =>
                              updateHolding(h.id, {
                                scenarioId: e.target.value || null,
                                manualOnly: false,
                              })
                            }
                          >
                            <option value="">— Manual only —</option>
                            {(h.symbol ? symbolScenarios : scenarios).map((sc) => (
                              <option key={sc.id} value={sc.id}>
                                {sc.symbol} · {sc.name}
                              </option>
                            ))}
                          </select>
                        </div>
                        <div>
                          <label className="label">Price basis</label>
                          <select
                            className="input"
                            value={h.basis}
                            onChange={(e) =>
                              updateHolding(h.id, {
                                basis: e.target.value as ValuationBasis | 'easy',
                              })
                            }
                          >
                            {BASIS_OPTIONS.map((o) => (
                              <option key={o.id} value={o.id}>
                                {o.label}
                              </option>
                            ))}
                          </select>
                        </div>
                      </div>
                    </div>
                  )}

                  {h.manualOnly && !isOption ? (
                  <div className="rounded-lg border border-white/10 bg-black/20 p-3">
                    <label className="label">
                      Position value by year ({displayCurrency})
                    </label>
                    <p className="mb-2 text-[10px] text-white/40">
                      Optional. Overrides qty × mark for that year (e.g. $0 at expiry, or negative
                      liability).
                    </p>
                    <div className="flex flex-wrap gap-2">
                      <input
                        className="input !w-24"
                        type="number"
                        min={currentYear}
                        placeholder="Year"
                        id={`oy-${h.id}`}
                      />
                      <input
                        className="input min-w-[8rem] flex-1"
                        type="text"
                        placeholder="Total $ e.g. 12K"
                        id={`ov-${h.id}`}
                        onKeyDown={(e) => {
                          if (e.key !== 'Enter') return
                          const yearEl = document.getElementById(
                            `oy-${h.id}`,
                          ) as HTMLInputElement
                          const valEl = document.getElementById(
                            `ov-${h.id}`,
                          ) as HTMLInputElement
                          const year = Number(yearEl?.value)
                          if (!year) return
                          setOverride(h, year, valEl?.value ?? '')
                          if (valEl) valEl.value = ''
                        }}
                      />
                      <button
                        type="button"
                        className="btn-ghost shrink-0"
                        onClick={() => {
                          const yearEl = document.getElementById(
                            `oy-${h.id}`,
                          ) as HTMLInputElement
                          const valEl = document.getElementById(
                            `ov-${h.id}`,
                          ) as HTMLInputElement
                          const year = Number(yearEl?.value)
                          if (!year) return
                          setOverride(h, year, valEl?.value ?? '')
                          if (valEl) valEl.value = ''
                        }}
                      >
                        Set
                      </button>
                    </div>
                    {h.yearOverrides.length > 0 && (
                      <ul className="mt-2 flex flex-wrap gap-1.5">
                        {h.yearOverrides
                          .slice()
                          .sort((a, b) => a.year - b.year)
                          .map((o) => (
                            <li
                              key={o.year}
                              className="inline-flex items-center gap-1 rounded-md border border-white/10 bg-white/5 px-2 py-0.5 text-[11px]"
                            >
                              <span className="text-white/50">{o.year}</span>
                              <span className="tabular-nums text-white/80">
                                {fmt(o.valueDollars)}
                              </span>
                              <button
                                type="button"
                                className="text-white/35 hover:text-red-300"
                                onClick={() =>
                                  updateHolding(h.id, {
                                    yearOverrides: h.yearOverrides.filter(
                                      (x) => x.year !== o.year,
                                    ),
                                  })
                                }
                              >
                                ×
                              </button>
                            </li>
                          ))}
                      </ul>
                    )}
                  </div>
                  ) : null}

                  {!isOption ? (
                    <HoldingActionsEditor
                      portfolio={portfolio}
                      holding={h}
                      scenarios={scenarios}
                      onChange={onChange}
                      displayCurrency={displayCurrency}
                      usdToChf={usdToChf}
                    />
                  ) : null}
                </div>
              )}
            </div>
          )
        })}
      </div>
      </>
      )}

      {pendingHoldingDelete ? (
        <ConfirmDialog
          title="Remove holding"
          onClose={() => setPendingHoldingDelete(null)}
          onConfirm={() => {
            removeHolding(pendingHoldingDelete.id)
            setPendingHoldingDelete(null)
          }}
        >
          <DeleteUsageBody usage={pendingHoldingDelete.usage}>
            <p>
              Remove <span className="font-semibold text-white">{pendingHoldingDelete.label}</span>{' '}
              from this portfolio?
            </p>
          </DeleteUsageBody>
        </ConfirmDialog>
      ) : null}

      {pendingDepositDelete ? (
        <ConfirmDialog
          title="Remove deposit"
          onClose={() => setPendingDepositDelete(null)}
          onConfirm={() => {
            removeDeposit(pendingDepositDelete.id)
            setPendingDepositDelete(null)
          }}
        >
          <p>
            Remove <span className="font-semibold text-white">{pendingDepositDelete.label}</span>?
          </p>
          <p>This cannot be undone.</p>
        </ConfirmDialog>
      ) : null}
    </div>
  )
}

/**
 * Local-state row so typing a year does not remount or fight parent re-renders.
 * Commits to portfolio state only on blur / Enter.
 */
function SignedQtyInput({
  value,
  onCommit,
  placeholder,
  min,
}: {
  value: number
  onCommit: (n: number) => void
  placeholder?: string
  min?: number
}) {
  const [text, setText] = useState(String(value))
  useEffect(() => {
    setText(String(value))
  }, [value])

  function allowed(raw: string) {
    if (raw === '' || raw === '.') return true
    if (raw === '-' || raw === '-.' || raw.startsWith('-')) {
      return min == null || min < 0
    }
    return /^\d*\.?\d*$/.test(raw)
  }

  return (
    <input
      className="input"
      type="text"
      inputMode="decimal"
      placeholder={placeholder}
      value={text}
      onChange={(e) => {
        const raw = e.target.value
        if (!allowed(raw)) return
        setText(raw)
      }}
      onBlur={() => {
        const v = Number(text)
        let next = Number.isFinite(v) ? v : 0
        if (min != null && next < min) next = min
        onCommit(next)
        setText(String(next))
      }}
      onKeyDown={(e) => {
        if (e.key === 'Enter') e.currentTarget.blur()
      }}
    />
  )
}

function roundInput(n: number): number {
  if (!Number.isFinite(n)) return n
  // Keep enough precision for inputs after FX conversion
  return Math.round(n * 10000) / 10000
}

function PerpetualDepositRow({
  perpetual,
  lastExplicitYear,
  resolvedUsd,
  displayCurrency,
  usdToChf,
  incomeCostScenarios,
  onChange,
}: {
  perpetual: PerpetualYearlyDeposit | null
  lastExplicitYear: number
  resolvedUsd: number
  displayCurrency: DisplayCurrency
  usdToChf: number | null
  incomeCostScenarios: CashflowScenario[]
  incomeCostLines: CashflowLine[]
  onChange: (patch: Partial<PerpetualYearlyDeposit> | null) => void
}) {
  const enabled = perpetual != null
  const source: PortfolioDepositSource = perpetual?.source === 'surplus' ? 'surplus' : 'fixed'
  const [amountText, setAmountText] = useState(
    perpetual && perpetual.amount > 0
      ? String(
          roundInput(
            amountToDisplay(
              perpetual.amount,
              perpetual.currency,
              displayCurrency,
              usdToChf,
            ),
          ),
        )
      : '',
  )
  const [percentText, setPercentText] = useState(
    perpetual?.surplusPercent != null && perpetual.surplusPercent !== 0
      ? String(perpetual.surplusPercent)
      : '',
  )

  useEffect(() => {
    setAmountText(
      perpetual && perpetual.amount > 0
        ? String(
            roundInput(
              amountToDisplay(
                perpetual.amount,
                perpetual.currency,
                displayCurrency,
                usdToChf,
              ),
            ),
          )
        : '',
    )
  }, [perpetual?.amount, perpetual?.currency, displayCurrency, usdToChf])

  useEffect(() => {
    setPercentText(
      perpetual?.surplusPercent != null && perpetual.surplusPercent !== 0
        ? String(perpetual.surplusPercent)
        : '',
    )
  }, [perpetual?.surplusPercent])

  const orderedScenarios = useMemo(
    () =>
      [...incomeCostScenarios].sort(
        (a, b) => a.sortOrder - b.sortOrder || a.name.localeCompare(b.name),
      ),
    [incomeCostScenarios],
  )

  const staleSurplusBudget =
    source === 'surplus' &&
    isStaleIncomeCostScenarioId(perpetual?.surplusScenarioId, incomeCostScenarios)

  return (
    <div className="rounded-lg border border-sky-500/20 bg-sky-500/[0.06] px-2 py-2">
      <div className="mb-1.5 flex flex-wrap items-center justify-between gap-2">
        <label className="inline-flex cursor-pointer items-center gap-2 text-xs text-white/80">
          <input
            type="checkbox"
            className="h-3.5 w-3.5 accent-sky-400"
            checked={enabled}
            onChange={(e) => {
              if (!e.target.checked) {
                onChange(null)
                return
              }
              onChange({
                amount: perpetual?.amount ?? 0,
                source: 'fixed',
                surplusScenarioId: null,
                surplusPercent: 0,
              })
            }}
          />
          <span className="font-medium">Yearly after last deposit</span>
        </label>
        <span className="text-[10px] text-white/40">
          Every year after {lastExplicitYear}
        </span>
      </div>
      {enabled ? (
        <div className="grid gap-2 sm:grid-cols-[6.5rem_minmax(0,1fr)] sm:items-start">
          <select
            className="input !py-1.5 !text-xs"
            value={source}
            onChange={(e) => {
              const next = e.target.value as PortfolioDepositSource
              if (next === 'fixed') {
                onChange({
                  source: 'fixed',
                  surplusScenarioId: null,
                  surplusPercent: 0,
                })
              } else {
                onChange({
                  source: 'surplus',
                  surplusScenarioId:
                    perpetual?.surplusScenarioId ?? orderedScenarios[0]?.id ?? null,
                  surplusPercent: perpetual?.surplusPercent ?? 100,
                })
              }
            }}
          >
            <option value="fixed">Fixed</option>
            <option value="surplus">% surplus</option>
          </select>
          {source === 'fixed' ? (
            <input
              className="input !py-1.5 !text-xs tabular-nums"
              type="text"
              inputMode="decimal"
              placeholder={`Amount / year (${displayCurrency})`}
              value={amountText}
              onChange={(e) => setAmountText(e.target.value)}
              onBlur={() => {
                const raw = amountText.trim()
                if (!raw) {
                  onChange({ amount: 0, source: 'fixed', currency: displayCurrency })
                  return
                }
                const parsed = parseMoney(raw)
                if (parsed == null || parsed < 0) {
                  setAmountText(
                    perpetual && perpetual.amount > 0
                      ? String(
                          roundInput(
                            amountToDisplay(
                              perpetual.amount,
                              perpetual.currency,
                              displayCurrency,
                              usdToChf,
                            ),
                          ),
                        )
                      : '',
                  )
                  return
                }
                // Store nominal amount in display currency (no FX bake-in)
                onChange({
                  amount: parsed,
                  currency: displayCurrency,
                  source: 'fixed',
                })
              }}
              onKeyDown={(e) => {
                if (e.key === 'Enter') e.currentTarget.blur()
              }}
            />
          ) : (
            <div className="space-y-1">
              <div className="flex flex-wrap gap-1.5">
                <select
                  className={`input min-w-[8rem] flex-1 !py-1.5 !text-xs ${
                    staleSurplusBudget ? 'border-amber-500/45 text-amber-100/90' : ''
                  }`}
                  value={perpetual?.surplusScenarioId ?? ''}
                  onChange={(e) =>
                    onChange({
                      source: 'surplus',
                      surplusScenarioId: e.target.value || null,
                    })
                  }
                >
                  <option value="" disabled>
                    {orderedScenarios.length ? 'Scenario…' : 'No Budget scenarios'}
                  </option>
                  {staleSurplusBudget && perpetual?.surplusScenarioId ? (
                    <option value={perpetual.surplusScenarioId}>Missing budget scenario</option>
                  ) : null}
                  {orderedScenarios.map((s) => (
                    <option key={s.id} value={s.id}>
                      {scenarioDisplayName(s)}
                    </option>
                  ))}
                </select>
                <div className="relative w-20 shrink-0">
                  <input
                    className="input !py-1.5 !pr-6 !text-xs tabular-nums"
                    type="text"
                    inputMode="decimal"
                    placeholder="%"
                    value={percentText}
                    onChange={(e) => setPercentText(e.target.value)}
                    onBlur={() => {
                      const n = Number(percentText.replace(/%/g, ''))
                      if (!Number.isFinite(n) || n < 0) {
                        setPercentText(
                          perpetual?.surplusPercent
                            ? String(perpetual.surplusPercent)
                            : '',
                        )
                        return
                      }
                      onChange({ source: 'surplus', surplusPercent: n })
                    }}
                    onKeyDown={(e) => {
                      if (e.key === 'Enter') e.currentTarget.blur()
                    }}
                  />
                  <span className="pointer-events-none absolute right-2 top-1/2 -translate-y-1/2 text-[11px] text-white/35">
                    %
                  </span>
                </div>
              </div>
              {staleSurplusBudget ? (
                <p className="text-[10px] leading-snug text-amber-300/90">
                  Missing budget scenario — pick a live scenario. Perpetual surplus uses 0 until
                  fixed.
                </p>
              ) : resolvedUsd > 0 ? (
                <p className="text-[10px] text-white/40">
                  ≈{' '}
                  {formatMoney(
                    toDisplay(resolvedUsd, displayCurrency, usdToChf),
                    displayCurrency,
                  )}
                  / year after {lastExplicitYear}
                </p>
              ) : null}
            </div>
          )}
        </div>
      ) : (
        <p className="text-[10px] text-white/35">
          Enable to add the same amount every year after your last explicit deposit year (
          {lastExplicitYear}).
        </p>
      )}
    </div>
  )
}

function DepositRow({
  deposit,
  resolvedAmount,
  minYear,
  cashAfter,
  canRemove,
  isOpening = false,
  highlighted = false,
  displayCurrency,
  usdToChf,
  incomeCostScenarios,
  incomeCostLines,
  onCommit,
  onRemove,
}: {
  deposit: PortfolioDeposit
  /** Resolved USD book amount (surplus % applied) */
  resolvedAmount: number
  minYear: number
  cashAfter: number
  canRemove: boolean
  isOpening?: boolean
  highlighted?: boolean
  displayCurrency: DisplayCurrency
  usdToChf: number | null
  incomeCostScenarios: CashflowScenario[]
  incomeCostLines: CashflowLine[]
  onCommit: (patch: Partial<PortfolioDeposit>) => void
  onRemove: () => void
}) {
  const source: PortfolioDepositSource = deposit.source === 'surplus' ? 'surplus' : 'fixed'
  const [yearText, setYearText] = useState(String(deposit.year))
  const [amountText, setAmountText] = useState(
    deposit.amount > 0
      ? String(
          roundInput(
            amountToDisplay(deposit.amount, deposit.currency, displayCurrency, usdToChf),
          ),
        )
      : '',
  )
  const [percentText, setPercentText] = useState(
    deposit.surplusPercent != null && deposit.surplusPercent !== 0
      ? String(deposit.surplusPercent)
      : '',
  )
  const alreadyDisplay = (): string => {
    const a = deposit.alreadyDeposited
    if (a == null || !(a > 0)) return ''
    if (source === 'surplus') {
      // stored as CHF
      return String(
        roundInput(amountToDisplay(a, 'CHF', displayCurrency, usdToChf)),
      )
    }
    return String(
      roundInput(
        amountToDisplay(a, deposit.currency, displayCurrency, usdToChf),
      ),
    )
  }
  const [alreadyText, setAlreadyText] = useState(alreadyDisplay)

  // Sync from parent only when this deposit's committed values change (not while typing)
  useEffect(() => {
    setYearText(String(deposit.year))
  }, [deposit.id, deposit.year])

  useEffect(() => {
    setAmountText(
      deposit.amount > 0
        ? String(
            roundInput(
              amountToDisplay(deposit.amount, deposit.currency, displayCurrency, usdToChf),
            ),
          )
        : '',
    )
  }, [deposit.id, deposit.amount, deposit.currency, displayCurrency, usdToChf])

  useEffect(() => {
    setPercentText(
      deposit.surplusPercent != null && deposit.surplusPercent !== 0
        ? String(deposit.surplusPercent)
        : '',
    )
  }, [deposit.id, deposit.surplusPercent])

  useEffect(() => {
    setAlreadyText(alreadyDisplay())
    // eslint-disable-next-line react-hooks/exhaustive-deps -- recompute from deposit fields
  }, [
    deposit.id,
    deposit.alreadyDeposited,
    deposit.currency,
    deposit.source,
    displayCurrency,
    usdToChf,
  ])

  const orderedScenarios = useMemo(
    () => [...incomeCostScenarios].sort((a, b) => a.sortOrder - b.sortOrder || a.name.localeCompare(b.name)),
    [incomeCostScenarios],
  )

  const staleSurplusBudget = isStaleIncomeCostScenarioId(
    deposit.surplusScenarioId,
    incomeCostScenarios,
  )

  const surplusPreview = useMemo(() => {
    if (source !== 'surplus' || !deposit.surplusScenarioId || staleSurplusBudget) return null
    const totals = scenarioTotals(incomeCostLines, deposit.surplusScenarioId)
    const surplusChf = Math.max(0, totals.netYearly)
    const pct = Number.isFinite(deposit.surplusPercent) ? Math.max(0, deposit.surplusPercent!) : 0
    const linked = orderedScenarios.find((s) => s.id === deposit.surplusScenarioId)
    if (!linked) return null
    return {
      surplusChf,
      depositChf: surplusChf * (pct / 100),
      scenarioName: linked.name,
    }
  }, [
    source,
    deposit.surplusScenarioId,
    deposit.surplusPercent,
    incomeCostLines,
    orderedScenarios,
    staleSurplusBudget,
  ])

  function commitYear() {
    const y = Number(yearText)
    if (!Number.isFinite(y) || y < minYear) {
      setYearText(String(deposit.year))
      return
    }
    if (y !== deposit.year) onCommit({ year: Math.floor(y) })
  }

  function commitAmount() {
    const raw = amountText.trim()
    if (!raw) {
      if (deposit.amount !== 0) onCommit({ amount: 0, currency: displayCurrency })
      return
    }
    const parsed = parseMoney(raw)
    if (parsed == null || parsed < 0) {
      setAmountText(
        deposit.amount > 0
          ? String(
              roundInput(
                amountToDisplay(deposit.amount, deposit.currency, displayCurrency, usdToChf),
              ),
            )
          : '',
      )
      return
    }
    // Store nominal amount in the currency the user is viewing — no FX bake-in
    if (parsed !== deposit.amount || deposit.currency !== displayCurrency) {
      onCommit({ amount: parsed, currency: displayCurrency })
    }
  }

  function commitPercent() {
    const raw = percentText.trim()
    if (!raw) {
      if ((deposit.surplusPercent ?? 0) !== 0) onCommit({ surplusPercent: 0 })
      return
    }
    const n = Number(raw.replace(/%/g, ''))
    if (!Number.isFinite(n) || n < 0) {
      setPercentText(
        deposit.surplusPercent != null && deposit.surplusPercent !== 0
          ? String(deposit.surplusPercent)
          : '',
      )
      return
    }
    if (n !== deposit.surplusPercent) onCommit({ surplusPercent: n })
  }

  function commitAlready() {
    const raw = alreadyText.trim()
    if (!raw) {
      if ((deposit.alreadyDeposited ?? 0) !== 0) onCommit({ alreadyDeposited: 0 })
      return
    }
    const parsed = parseMoney(raw)
    if (parsed == null || parsed < 0) {
      setAlreadyText(alreadyDisplay())
      return
    }
    // Store like fixed amount (display currency) or CHF for surplus
    let stored = parsed
    if (source === 'surplus') {
      // User types in display currency → CHF
      if (displayCurrency === 'USD' && usdToChf != null && usdToChf > 0) {
        stored = parsed * usdToChf
      }
    } else {
      // fixed: store in display currency (same as amount commit)
      stored = parsed
    }
    if (stored !== (deposit.alreadyDeposited ?? 0)) {
      onCommit({
        alreadyDeposited: stored,
        ...(source === 'fixed' ? { currency: displayCurrency } : {}),
      })
    }
  }

  function setSource(next: PortfolioDepositSource) {
    if (next === source) return
    if (next === 'fixed') {
      onCommit({
        source: 'fixed',
        surplusScenarioId: null,
        surplusPercent: undefined,
      })
    } else {
      const first = orderedScenarios[0]?.id ?? null
      onCommit({
        source: 'surplus',
        surplusScenarioId: deposit.surplusScenarioId ?? first,
        surplusPercent: deposit.surplusPercent ?? 100,
        amount: deposit.amount,
      })
    }
  }

  const remainingUsd = Math.max(
    0,
    resolvedAmount -
      (source === 'surplus'
        ? usdToChf != null && usdToChf > 0
          ? (deposit.alreadyDeposited ?? 0) / usdToChf
          : (deposit.alreadyDeposited ?? 0)
        : fixedAmountToUsd(deposit.alreadyDeposited ?? 0, deposit.currency, usdToChf)),
  )

  return (
    <div
      data-portfolio-focus={isOpening ? 'opening-cash' : undefined}
      className={`grid grid-cols-1 items-start gap-2 sm:grid-cols-[10rem_6.5rem_minmax(0,1fr)_auto_auto] sm:items-center ${
        isOpening ? 'rounded-lg border border-emerald-500/20 bg-emerald-500/[0.06] px-0.5 py-1' : ''
      } ${highlighted ? 'ring-1 ring-amber-400/50 bg-amber-500/10' : ''}`}
    >
      {isOpening ? (
        <div className="px-2 text-sm tabular-nums text-white/70" title="Opening cash year">
          {minYear}
          <div className="text-[10px] font-medium uppercase tracking-wide text-emerald-400/80">
            Current
          </div>
        </div>
      ) : (
        <div className="flex max-w-full flex-wrap items-center gap-1.5">
          <input
            className="input tabular-nums !w-[4.75rem] shrink-0 px-2"
            type="number"
            min={minYear}
            step={1}
            value={yearText}
            onChange={(e) => setYearText(e.target.value)}
            onBlur={commitYear}
            onKeyDown={(e) => {
              if (e.key === 'Enter') e.currentTarget.blur()
            }}
            aria-label="Deposit year"
          />
          <select
            className="input !w-[4.5rem] shrink-0 !px-2 !py-1.5 !text-xs"
            value={deposit.month ?? ''}
            onChange={(e) => {
              const raw = e.target.value
              if (!raw) {
                if (deposit.month != null) onCommit({ month: null })
                return
              }
              const m = Number(raw)
              if (m >= 1 && m <= 12 && m !== deposit.month) onCommit({ month: m })
            }}
            title="Optional month (blank = year-only)"
            aria-label="Deposit month"
          >
            <option value="">Mo</option>
            {MONTH_LABELS.map((label, i) => (
              <option key={label} value={i + 1}>
                {label.slice(0, 3)}
              </option>
            ))}
          </select>
        </div>
      )}

      <select
        className="input !py-1.5 !text-xs"
        value={source}
        onChange={(e) => setSource(e.target.value as PortfolioDepositSource)}
        aria-label="Deposit source"
      >
        <option value="fixed">Fixed</option>
        <option value="surplus">% surplus</option>
      </select>

      <div className="min-w-0 space-y-1">
        {isOpening && source === 'fixed' && (
          <div className="text-[10px] font-medium uppercase tracking-wide text-white/40">
            Current cash (opening)
          </div>
        )}
        {source === 'fixed' ? (
          <input
            className="input"
            type="text"
            inputMode="decimal"
            placeholder={`e.g. 10K ${displayCurrency}`}
            value={amountText}
            onChange={(e) => setAmountText(e.target.value)}
            onBlur={commitAmount}
            onKeyDown={(e) => {
              if (e.key === 'Enter') e.currentTarget.blur()
            }}
          />
        ) : (
          <div className="space-y-1.5">
            <div className="flex flex-wrap gap-1.5">
              <select
                className={`input min-w-[8rem] flex-1 !py-1.5 !text-xs ${
                  staleSurplusBudget ? 'border-amber-500/45 text-amber-100/90' : ''
                }`}
                value={deposit.surplusScenarioId ?? ''}
                onChange={(e) =>
                  onCommit({
                    source: 'surplus',
                    surplusScenarioId: e.target.value || null,
                  })
                }
                aria-label="Budget scenario for surplus"
              >
                <option value="" disabled>
                  {orderedScenarios.length ? 'Scenario…' : 'No Budget scenarios'}
                </option>
                {staleSurplusBudget && deposit.surplusScenarioId ? (
                  <option value={deposit.surplusScenarioId}>Missing budget scenario</option>
                ) : null}
                {orderedScenarios.map((s) => {
                  const net = scenarioTotals(incomeCostLines, s.id).netYearly
                  return (
                    <option key={s.id} value={s.id}>
                      {scenarioDisplayName(s)}
                      {net >= 0 ? ` · surplus CHF ${Math.round(net).toLocaleString()}` : ' · deficit'}
                    </option>
                  )
                })}
              </select>
              <div className="relative w-20 shrink-0">
                <input
                  className="input !py-1.5 !pr-6 !text-xs tabular-nums"
                  type="text"
                  inputMode="decimal"
                  placeholder="%"
                  value={percentText}
                  onChange={(e) => setPercentText(e.target.value)}
                  onBlur={commitPercent}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter') e.currentTarget.blur()
                  }}
                  aria-label="Percent of surplus"
                />
                <span className="pointer-events-none absolute right-2 top-1/2 -translate-y-1/2 text-[11px] text-white/35">
                  %
                </span>
              </div>
            </div>
            {staleSurplusBudget ? (
              <p className="text-[10px] leading-snug text-amber-300/90">
                Missing budget scenario — pick a live scenario. Surplus preview and plan amounts use
                0 until fixed.
                {usdToChf == null ? (
                  <span className="text-amber-300/80"> (also needs FX rate)</span>
                ) : null}
              </p>
            ) : surplusPreview ? (
              <p className="text-[10px] leading-snug text-white/40">
                {surplusPreview.scenarioName}: surplus{' '}
                <span className="tabular-nums text-white/60">
                  {formatMoney(surplusPreview.surplusChf, 'CHF')}
                </span>
                /yr → plan{' '}
                <span className="tabular-nums text-emerald-400/85">
                  {formatMoney(
                    toDisplay(resolvedAmount, displayCurrency, usdToChf),
                    displayCurrency,
                  )}
                </span>
                {usdToChf == null ? (
                  <span className="text-amber-300/80"> (needs FX rate)</span>
                ) : null}
              </p>
            ) : (
              <p className="text-[10px] text-white/35">
                Pick a Budget scenario and % of its yearly net surplus.
              </p>
            )}
          </div>
        )}

        {!isOpening && (
          <div className="mt-1.5 flex flex-wrap items-center gap-2">
            <label className="text-[10px] text-white/40">Already deposited</label>
            <input
              className="input !w-28 !py-1 !text-xs tabular-nums"
              type="text"
              inputMode="decimal"
              placeholder="0"
              value={alreadyText}
              onChange={(e) => setAlreadyText(e.target.value)}
              onBlur={commitAlready}
              onKeyDown={(e) => {
                if (e.key === 'Enter') e.currentTarget.blur()
              }}
              title="How much of this year's plan is already in opening cash"
            />
            <span className="text-[10px] text-white/40">
              Remaining{' '}
              <span className="tabular-nums text-white/70">
                {formatMoney(toDisplay(remainingUsd, displayCurrency, usdToChf), displayCurrency)}
              </span>
            </span>
          </div>
        )}
      </div>
      <div className="min-w-[5.5rem] text-right text-xs tabular-nums text-white/50">
        {formatMoney(toDisplay(cashAfter, displayCurrency, usdToChf), displayCurrency)}
      </div>
      <button
        type="button"
        className="btn-ghost !py-1.5 !text-xs text-red-300/80 disabled:opacity-30"
        disabled={!canRemove}
        onClick={onRemove}
        title={isOpening ? 'Opening cash cannot be removed' : 'Remove deposit'}
      >
        {isOpening ? '—' : 'Remove'}
      </button>
    </div>
  )
}
