import {
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
  type ReactNode,
} from 'react'
import type {
  DisplayCurrency,
  PortfolioExternalCashFlow,
  PortfolioTrade,
  PortfolioTradeEvent,
  PortfolioTradeInstrument,
  PortfolioTradeSide,
  SavedPortfolio,
  SavedScenario,
} from '../../types'
import type { PerformanceLogDrawerKind } from '../../lib/performanceTradeLog'
import { optionLabel, parseOccSymbol } from '../../lib/optionContract'
import {
  contractFieldsFromOcc,
  parseIbOptionDescription,
} from '../../lib/portfolioOptionTradeParse'
import {
  formatLinkedEquityTradeLabel,
  linkedEquityTradeCandidates,
  optionTradesLinkingToEquity,
  stripLinkedTradeIdUnlessLifecycleOption,
} from '../../lib/portfolioLinkedEquityTrades'
import { formatInputNumber } from '../common/MoneyInput'
import type { PriceHistoryPoint } from '../../lib/priceHistory'
import {
  applyEquityTradeHoldingLink,
  defaultTradeCurrencyForSymbol,
  equityHoldingForTradePrefill,
  equityHoldingsForTradeSymbol,
  holdingEquityTradeSymbol,
  normalizePortfolioTrade,
  positionPrefillFromHolding,
  resolveSymbolMark,
  todayIsoDate,
} from '../../lib/portfolioTrades'

type Props = {
  open: boolean
  draft: PortfolioTrade | null
  flowDraft: PortfolioExternalCashFlow | null
  logKind: PerformanceLogDrawerKind
  onLogKindChange: (kind: PerformanceLogDrawerKind) => void
  portfolio: SavedPortfolio
  scenarios: SavedScenario[]
  bookTrades: PortfolioTrade[]
  historyBySymbol?: Record<string, PriceHistoryPoint[]>
  quoteCurrencyBySymbol?: Record<string, DisplayCurrency>
  onClose: () => void
  onSave: (trade: PortfolioTrade) => boolean
  onSaveFlow: (flow: PortfolioExternalCashFlow) => boolean
  editingExistingWire?: boolean
}

function FieldLabel({ children }: { children: ReactNode }) {
  return (
    <label className="mb-1 block text-[11px] font-semibold uppercase tracking-wide text-white/45">
      {children}
    </label>
  )
}

export function PortfolioTradeDrawer({
  open,
  draft,
  flowDraft,
  logKind,
  onLogKindChange,
  portfolio,
  scenarios,
  bookTrades,
  historyBySymbol = {},
  quoteCurrencyBySymbol = {},
  onClose,
  onSave,
  onSaveFlow,
  editingExistingWire = false,
}: Props) {
  const [symbol, setSymbol] = useState('')
  const [side, setSide] = useState<PortfolioTradeSide>('buy')
  const [tradeDate, setTradeDate] = useState(todayIsoDate())
  const [shares, setShares] = useState('')
  const [price, setPrice] = useState('')
  const [fees, setFees] = useState('')
  const [currency, setCurrency] = useState<DisplayCurrency>('USD')
  const [feesCurrency, setFeesCurrency] = useState<DisplayCurrency>('USD')
  const [instrument, setInstrument] = useState<PortfolioTradeInstrument>('equity')
  const [event, setEvent] = useState<PortfolioTradeEvent>('trade')
  const [note, setNote] = useState('')
  const [holdingId, setHoldingId] = useState<string | undefined>()
  const [linkedTradeId, setLinkedTradeId] = useState('')
  const [error, setError] = useState<string | null>(null)
  const [wireDirection, setWireDirection] =
    useState<PortfolioExternalCashFlow['direction']>('deposit')
  const [wireAmount, setWireAmount] = useState('')
  const [wireCurrency, setWireCurrency] = useState<DisplayCurrency>('USD')
  const [wireDate, setWireDate] = useState(todayIsoDate())
  const [wireNote, setWireNote] = useState('')
  const [applyToPortfolio, setApplyToPortfolio] = useState(true)
  /** Avoid re-seeding local form state when parent passes new object refs (portfolio, draft). */
  const tradeFormSeedKeyRef = useRef<string | null>(null)
  const wireFormSeedKeyRef = useRef<string | null>(null)
  const applyPortfolioSeedRef = useRef<string | null>(null)

  useEffect(() => {
    if (!open) {
      tradeFormSeedKeyRef.current = null
      wireFormSeedKeyRef.current = null
      applyPortfolioSeedRef.current = null
    }
  }, [open])

  useEffect(() => {
    if (!open || logKind !== 'wire' || !flowDraft) return
    const seedKey = flowDraft.id
    if (wireFormSeedKeyRef.current === seedKey) return
    wireFormSeedKeyRef.current = seedKey
    setWireDate(flowDraft.flowDate)
    setWireDirection(flowDraft.direction)
    setWireAmount(
      flowDraft.amount > 0 ? formatInputNumber(flowDraft.amount, 2) : '',
    )
    setWireCurrency(flowDraft.currency)
    setWireNote(flowDraft.note ?? '')
    setError(null)
  }, [open, logKind, flowDraft])

  useEffect(() => {
    if (!open || !draft || logKind === 'wire') return
    const seedKey = `${logKind}:${draft.id}`
    if (tradeFormSeedKeyRef.current === seedKey) return
    tradeFormSeedKeyRef.current = seedKey
    const byId = draft.holdingId
      ? equityHoldingForTradePrefill(portfolio, scenarios, {
          holdingId: draft.holdingId,
        })
      : null
    const resolvedSymbol =
      draft.symbol.trim().toUpperCase() ||
      (byId ? holdingEquityTradeSymbol(byId, scenarios) ?? '' : '')
    setSymbol(resolvedSymbol)
    setSide(draft.side)
    setTradeDate(draft.tradeDate)
    setShares(draft.shares > 0 ? formatInputNumber(draft.shares, 6) : '')
    setPrice(draft.price > 0 ? formatInputNumber(draft.price, 4) : '')
    setFees(
      draft.fees != null && draft.fees > 0 ? formatInputNumber(draft.fees, 2) : '',
    )
    setCurrency(draft.currency ?? defaultTradeCurrencyForSymbol(resolvedSymbol, quoteCurrencyBySymbol))
    setFeesCurrency(draft.feesCurrency ?? draft.currency ?? 'USD')
    setInstrument(draft.instrument === 'option' ? 'option' : 'equity')
    setEvent(draft.event ?? 'trade')
    setNote(draft.note ?? '')
    setHoldingId(draft.holdingId ?? byId?.id)
    setLinkedTradeId(draft.linkedTradeId ?? '')
    setError(null)
  }, [open, draft, portfolio, scenarios, quoteCurrencyBySymbol, logKind])

  useEffect(() => {
    if (!open || logKind === 'wire') {
      if (!open) applyPortfolioSeedRef.current = null
      return
    }
    const seedKey = `${logKind}:${draft?.id ?? ''}`
    if (applyPortfolioSeedRef.current === seedKey) return
    applyPortfolioSeedRef.current = seedKey
    setApplyToPortfolio(true)
  }, [open, logKind, draft?.id])

  useEffect(() => {
    if (logKind === 'equity') setInstrument('equity')
    if (logKind === 'option') setInstrument('option')
  }, [logKind])

  const optionContractFields = useMemo(() => {
    if (logKind === 'wire' || instrument !== 'option' || !symbol.trim()) return null
    const parsed =
      parseOccSymbol(symbol.trim().toUpperCase()) ?? parseIbOptionDescription(symbol)
    if (!parsed) return null
    return contractFieldsFromOcc(parsed.occSymbol)
  }, [instrument, symbol])

  const sharesNForLink = useMemo(() => {
    const n = Number(shares)
    return Number.isFinite(n) && n > 0 ? n : 0
  }, [shares])

  const linkedEquityCandidates = useMemo(() => {
    if (instrument !== 'option' || (event !== 'assign' && event !== 'exercise')) {
      return []
    }
    if (!draft) return []
    return linkedEquityTradeCandidates(
      {
        id: draft.id,
        portfolioId: portfolio.id,
        symbol,
        tradeDate,
        shares: sharesNForLink,
        multiplier: optionContractFields?.multiplier,
        event,
        underlying: optionContractFields?.underlying,
        right: optionContractFields?.right,
        linkedTradeId: linkedTradeId || null,
      },
      bookTrades,
    )
  }, [
    instrument,
    event,
    draft,
    portfolio.id,
    symbol,
    tradeDate,
    sharesNForLink,
    optionContractFields,
    linkedTradeId,
    bookTrades,
  ])

  const linkingOptionRows = useMemo(() => {
    if (instrument !== 'equity' || !draft?.id) return []
    return optionTradesLinkingToEquity(draft.id, bookTrades)
  }, [instrument, draft?.id, bookTrades])

  useEffect(() => {
    if (!open) return
    if (instrument !== 'option' || (event !== 'assign' && event !== 'exercise')) {
      if (linkedTradeId) setLinkedTradeId('')
      return
    }
    if (!linkedTradeId) return
    if (linkedEquityCandidates.some((t) => t.id === linkedTradeId)) return
    setLinkedTradeId('')
  }, [open, instrument, event, linkedTradeId, linkedEquityCandidates])

  const symbolHoldings = useMemo(() => {
    const sym = symbol.trim().toUpperCase()
    if (!sym) return []
    return equityHoldingsForTradeSymbol(portfolio, scenarios, sym)
  }, [portfolio, scenarios, symbol])

  const matchedHolding = useMemo(
    () =>
      equityHoldingForTradePrefill(portfolio, scenarios, {
        symbol,
        holdingId,
      }),
    [portfolio, scenarios, symbol, holdingId],
  )

  const matchedTicker = matchedHolding
    ? holdingEquityTradeSymbol(matchedHolding, scenarios)
    : null

  useEffect(() => {
    if (!open || !symbol.trim()) return
    if (draft && draft.symbol === symbol.trim().toUpperCase() && draft.price > 0) return
    setCurrency(defaultTradeCurrencyForSymbol(symbol, quoteCurrencyBySymbol))
  }, [symbol, quoteCurrencyBySymbol, open, draft])

  const applyPosition = useCallback(() => {
    if (!matchedHolding) return
    const ticker =
      holdingEquityTradeSymbol(matchedHolding, scenarios) ?? symbol.trim()
    const hist = historyBySymbol[ticker.toUpperCase()] ?? []
    const histCur = quoteCurrencyBySymbol[ticker.toUpperCase()]
    const mark = resolveSymbolMark(
      ticker,
      portfolio,
      scenarios,
      hist,
      tradeDate,
      histCur,
    )
    const prefill = positionPrefillFromHolding(matchedHolding, mark)
    setShares(prefill.shares > 0 ? formatInputNumber(prefill.shares, 6) : '')
    setHoldingId(prefill.holdingId)
    if (prefill.price != null) {
      setPrice(formatInputNumber(prefill.price, 4))
      if (mark?.currency) setCurrency(mark.currency)
    }
    if (!symbol.trim() && ticker) {
      setSymbol(ticker.toUpperCase())
    }
    setError(null)
  }, [
    matchedHolding,
    historyBySymbol,
    portfolio,
    scenarios,
    tradeDate,
    symbol,
    quoteCurrencyBySymbol,
  ])

  if (!open) return null
  if (logKind === 'wire' && !flowDraft) return null
  if (logKind !== 'wire' && !draft) return null

  const handleWireSubmit = (e: React.FormEvent) => {
    e.preventDefault()
    if (!flowDraft) return
    const amt = Math.abs(Number(wireAmount))
    const flowDate = wireDate.slice(0, 10)
    if (!flowDate || !Number.isFinite(amt) || amt <= 0) {
      setError('Check date, amount, and direction.')
      return
    }
    const ok = onSaveFlow({
      ...flowDraft,
      flowDate,
      amount: amt,
      direction: wireDirection,
      currency: wireCurrency,
      note: wireNote.trim() || undefined,
    })
    if (ok) onClose()
  }

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault()
    if (!draft) return
    const sharesN = Number(shares)
    const priceN = Number(price)
    const feesN = fees.trim() === '' ? 0 : Number(fees)
    const symInput = symbol.trim()
    const ib = instrument === 'option' ? parseIbOptionDescription(symInput) : null
    const candidate: PortfolioTrade = {
      ...draft,
      symbol: ib?.occSymbol ?? symInput.toUpperCase(),
      side,
      tradeDate,
      shares: sharesN,
      price: priceN,
      currency,
      fees: feesN,
      feesCurrency,
      instrument,
      event,
      note: note.trim() || undefined,
      holdingId: instrument === 'equity' ? holdingId : undefined,
      underlying: ib?.underlying,
      right: ib?.right,
      strike: ib?.strike,
      expiry: ib?.expiration,
      multiplier: ib?.multiplier,
      linkedTradeId: linkedTradeId.trim() || undefined,
    }
    const normalized = normalizePortfolioTrade(
      stripLinkedTradeIdUnlessLifecycleOption(candidate),
    )
    if (!normalized) {
      setError(
        instrument === 'option'
          ? 'Check option symbol/description, date, contracts, and price.'
          : 'Check symbol (equity ticker), date (YYYY-MM-DD), shares, and price.',
      )
      return
    }
    const linked = applyEquityTradeHoldingLink(normalized, portfolio, scenarios)
    const wantsApply =
      instrument === 'equity' &&
      event === 'trade' &&
      applyToPortfolio
    if (wantsApply && symbolHoldings.length > 1 && !linked.holdingId) {
      setError('Several positions match this ticker — pick which row to update.')
      return
    }
    const withApply: PortfolioTrade = {
      ...linked,
      applyToPortfolio: wantsApply,
    }
    const ok = onSave(withApply)
    if (ok) onClose()
  }

  const drawerTitle =
    logKind === 'wire'
      ? editingExistingWire
        ? 'Edit wire'
        : 'Log wire'
      : draft?.id && (draft?.price ?? 0) > 0
        ? 'Edit trade'
        : 'Log trade'

  return (
    <div
      className="fixed inset-0 z-[55] flex justify-end bg-black/60"
      role="presentation"
      onClick={onClose}
    >
      <aside
        className="flex h-full w-full max-w-md flex-col border-l border-white/10 bg-[#121820] shadow-2xl"
        role="dialog"
        aria-label={drawerTitle}
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-center justify-between border-b border-white/10 px-4 py-3">
          <h3 className="text-sm font-semibold text-white">{drawerTitle}</h3>
          <button
            type="button"
            className="rounded px-2 py-1 text-sm text-white/50 hover:bg-white/10 hover:text-white"
            onClick={onClose}
          >
            Close
          </button>
        </div>

        <form
          className="flex min-h-0 flex-1 flex-col gap-4 overflow-y-auto px-4 py-4"
          onSubmit={logKind === 'wire' ? handleWireSubmit : handleSubmit}
        >
          <div>
            <FieldLabel>Type</FieldLabel>
            <div className="inline-flex gap-1" role="group" aria-label="Equity, option, or wire">
              {(['equity', 'option', 'wire'] as const).map((k) => (
                <button
                  key={k}
                  type="button"
                  className={`rounded-md px-3 py-1.5 text-xs font-medium capitalize ${
                    logKind === k
                      ? 'bg-emerald-500/25 text-emerald-200'
                      : 'bg-white/5 text-white/55 hover:text-white'
                  }`}
                  onClick={() => onLogKindChange(k)}
                >
                  {k}
                </button>
              ))}
            </div>
          </div>
          {logKind === 'wire' ? (
            <>
              <div>
                <FieldLabel>Date</FieldLabel>
                <input
                  type="date"
                  className="input"
                  value={wireDate}
                  onChange={(e) => setWireDate(e.target.value)}
                  required
                />
              </div>
              <div>
                <FieldLabel>Direction</FieldLabel>
                <select
                  className="input !py-1.5 !text-xs"
                  value={wireDirection}
                  onChange={(e) =>
                    setWireDirection(
                      e.target.value === 'withdrawal' ? 'withdrawal' : 'deposit',
                    )
                  }
                >
                  <option value="deposit">Deposit</option>
                  <option value="withdrawal">Withdrawal</option>
                </select>
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <FieldLabel>Amount</FieldLabel>
                  <input
                    className="input tabular-nums"
                    inputMode="decimal"
                    value={wireAmount}
                    onChange={(e) => setWireAmount(e.target.value)}
                    required
                  />
                </div>
                <div>
                  <FieldLabel>Currency</FieldLabel>
                  <select
                    className="input"
                    value={wireCurrency}
                    onChange={(e) =>
                      setWireCurrency(e.target.value === 'CHF' ? 'CHF' : 'USD')
                    }
                  >
                    <option value="USD">USD</option>
                    <option value="CHF">CHF</option>
                  </select>
                </div>
              </div>
              <div>
                <FieldLabel>Note (optional)</FieldLabel>
                <textarea
                  className="input min-h-[4rem] resize-y"
                  value={wireNote}
                  onChange={(e) => setWireNote(e.target.value)}
                  maxLength={500}
                />
              </div>
            </>
          ) : null}
          {logKind !== 'wire' ? (
            <>
          {instrument === 'option' ? (
            <div>
              <FieldLabel>Event</FieldLabel>
              <select
                className="input !py-1.5 !text-xs"
                value={event}
                onChange={(e) => setEvent(e.target.value as PortfolioTradeEvent)}
                data-testid="trade-drawer-event"
              >
                <option value="trade">Trade</option>
                <option value="expire">Expire</option>
                <option value="assign">Assign</option>
                <option value="exercise">Exercise</option>
              </select>
            </div>
          ) : null}
          {instrument === 'option' && (event === 'assign' || event === 'exercise') ? (
            <div>
              <FieldLabel>Linked trade</FieldLabel>
              <select
                className="input !py-1.5 !text-xs"
                value={linkedTradeId}
                onChange={(e) => setLinkedTradeId(e.target.value)}
                data-testid="trade-drawer-linked-trade"
                disabled={sharesNForLink <= 0 || !optionContractFields}
              >
                <option value="">None</option>
                {linkedEquityCandidates.map((t) => (
                  <option key={t.id} value={t.id}>
                    {formatLinkedEquityTradeLabel(t)}
                  </option>
                ))}
              </select>
              <p className="mt-1 text-[11px] text-white/45">
                {optionContractFields
                  ? 'Equity on this book: same underlying, date within 7 days, shares ≈ contracts × multiplier.'
                  : 'Enter a valid option symbol to list follow-on stock trades.'}
              </p>
            </div>
          ) : null}
          {instrument === 'equity' && linkingOptionRows.length > 0 ? (
            <div className="rounded-lg border border-white/10 bg-white/[0.03] px-3 py-2">
              <p className="text-[11px] font-semibold uppercase tracking-wide text-white/45">
                Linked option events
              </p>
              <ul className="mt-1 space-y-0.5 text-xs text-white/70">
                {linkingOptionRows.map((t) => (
                  <li key={t.id}>
                    {t.event} · {t.symbol} · {t.tradeDate}
                  </li>
                ))}
              </ul>
            </div>
          ) : null}
          <div>
            <FieldLabel>{instrument === 'option' ? 'OCC or IB description' : 'Symbol'}</FieldLabel>
            <input
              className="input"
              value={symbol}
              onChange={(e) => {
                const next = e.target.value.toUpperCase()
                setSymbol(next)
                const match = equityHoldingForTradePrefill(portfolio, scenarios, {
                  symbol: next,
                })
                setHoldingId(match?.id)
              }}
              placeholder={
                instrument === 'option' ? 'e.g. HIMS 16OCT26 25 P' : 'e.g. AAPL'
              }
              autoComplete="off"
              required
            />
            {applyToPortfolio &&
            instrument === 'equity' &&
            symbolHoldings.length > 1 ? (
              <div className="mt-2">
                <FieldLabel>Position row</FieldLabel>
                <select
                  className="input !py-1.5 !text-xs"
                  value={holdingId ?? ''}
                  onChange={(e) =>
                    setHoldingId(e.target.value.trim() || undefined)
                  }
                  required={applyToPortfolio}
                  data-testid="trade-drawer-holding-pick"
                >
                  <option value="">Choose holding…</option>
                  {symbolHoldings.map((h) => (
                    <option key={h.id} value={h.id}>
                      {(h.label ?? h.symbol).trim() || h.symbol} ·{' '}
                      {h.sharesHeld.toLocaleString()} sh
                    </option>
                  ))}
                </select>
              </div>
            ) : null}
            {matchedHolding && matchedTicker ? (
              <button
                type="button"
                data-testid="use-position-chip"
                className="mt-2 inline-flex items-center gap-1.5 rounded-full border border-sky-400/45 bg-sky-500/15 px-3 py-1.5 text-xs font-semibold text-sky-100 shadow-sm hover:bg-sky-500/25"
                onClick={applyPosition}
              >
                Use position
                <span className="font-normal text-sky-200/90">
                  {matchedTicker} · {matchedHolding.sharesHeld.toLocaleString()} sh
                </span>
              </button>
            ) : null}
            {instrument === 'option' && symbol.trim() ? (
              <p className="mt-1 text-[11px] text-white/45">
                {(() => {
                  const c =
                    parseOccSymbol(symbol.trim().toUpperCase()) ??
                    parseIbOptionDescription(symbol)
                  return c ? optionLabel(c) : 'Parse description or enter OCC'
                })()}
              </p>
            ) : null}
          </div>

          <div>
            <FieldLabel>Side</FieldLabel>
            <div className="inline-flex gap-1" role="group" aria-label="Buy or sell">
              {(['buy', 'sell'] as const).map((s) => (
                <button
                  key={s}
                  type="button"
                  data-testid={`trade-drawer-side-${s}`}
                  className={`rounded-md px-3 py-1.5 text-xs font-medium capitalize ${
                    side === s
                      ? s === 'buy'
                        ? 'bg-emerald-500/25 text-emerald-200'
                        : 'bg-red-500/20 text-red-200'
                      : 'bg-white/5 text-white/55 hover:text-white'
                  }`}
                  onClick={() => setSide(s)}
                >
                  {s}
                </button>
              ))}
            </div>
          </div>

          <div>
            <FieldLabel>Date</FieldLabel>
            <div className="flex gap-2">
              <input
                type="date"
                className="input flex-1"
                value={tradeDate}
                onChange={(e) => setTradeDate(e.target.value)}
                required
              />
              <button
                type="button"
                className="btn-ghost shrink-0 !text-xs"
                onClick={() => setTradeDate(todayIsoDate())}
              >
                Today
              </button>
            </div>
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div>
              <FieldLabel>{instrument === 'option' ? 'Contracts' : 'Shares'}</FieldLabel>
              <input
                className="input tabular-nums"
                inputMode="decimal"
                value={shares}
                onChange={(e) => setShares(e.target.value)}
                required
              />
            </div>
            <div>
              <FieldLabel>Currency</FieldLabel>
              <select
                className="input"
                value={currency}
                onChange={(e) => setCurrency(e.target.value === 'CHF' ? 'CHF' : 'USD')}
                aria-label="Trade currency"
              >
                <option value="USD">USD</option>
                <option value="CHF">CHF</option>
              </select>
            </div>
          </div>

          <div>
            <FieldLabel>Price ({currency})</FieldLabel>
            <input
              className="input tabular-nums"
              inputMode="decimal"
              value={price}
              onChange={(e) => setPrice(e.target.value)}
              required
            />
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div>
              <FieldLabel>Fees (optional)</FieldLabel>
              <input
                className="input tabular-nums"
                inputMode="decimal"
                value={fees}
                onChange={(e) => setFees(e.target.value)}
                placeholder="0"
              />
            </div>
            <div>
              <FieldLabel>Fee currency</FieldLabel>
              <select
                className="input"
                value={feesCurrency}
                onChange={(e) =>
                  setFeesCurrency(e.target.value === 'CHF' ? 'CHF' : 'USD')
                }
              >
                <option value="USD">USD</option>
                <option value="CHF">CHF</option>
              </select>
            </div>
          </div>

          <div>
            <FieldLabel>Note (optional)</FieldLabel>
            <textarea
              className="input min-h-[4rem] resize-y"
              value={note}
              onChange={(e) => setNote(e.target.value)}
              maxLength={500}
            />
          </div>

          {instrument === 'equity' && event === 'trade' ? (
            <label className="flex cursor-pointer items-start gap-2 rounded-lg border border-white/10 bg-white/[0.03] px-3 py-2.5 text-xs text-white/75">
              <input
                type="checkbox"
                className="mt-0.5"
                checked={applyToPortfolio}
                onChange={(e) => setApplyToPortfolio(e.target.checked)}
                data-testid="trade-drawer-apply-portfolio"
              />
              <span>
                <span className="font-semibold text-white">Apply to portfolio</span>
                <span className="mt-0.5 block text-white/45">
                  Update opening cash, shares held, and planned actions for the trade year.
                  Off = log only (Performance ledger).
                </span>
              </span>
            </label>
          ) : null}

          </>
          ) : null}

          {error ? (
            <p className="rounded-lg border border-red-500/30 bg-red-500/10 px-3 py-2 text-xs text-red-300">
              {error}
            </p>
          ) : null}

          <div className="mt-auto flex gap-2 border-t border-white/10 pt-4">
            <button type="button" className="btn-ghost flex-1" onClick={onClose}>
              Cancel
            </button>
            <button type="submit" className="btn-primary flex-1">
              {logKind === 'wire' ? 'Save wire' : 'Save trade'}
            </button>
          </div>
        </form>
      </aside>
    </div>
  )
}