import { useEffect, useMemo, useState } from 'react'
import type { DisplayCurrency, SavedPortfolio, SavedScenario } from '../../types'
import { PortaledDetailTooltip } from '../common/PortaledDetailTooltip'
import {
  buildCashLiquidityTimeline,
  formatTimelineSigned,
  type CashLedgerOrderingMode,
  type CashTimelineColumn,
} from '../../lib/portfolioCashTimeline'
import {
  getCashLedgerOrdering,
  PORTFOLIO_CASH_LEDGER_ORDERING_KEY,
  setCashLedgerOrdering,
} from '../../lib/portfolioCashLedgerOrdering'
import type { DepositResolveContext } from '../../lib/portfolio'

const ORDERING_OPTIONS: { id: CashLedgerOrderingMode; label: string }[] = [
  { id: 'optimistic', label: 'Optimistic' },
  { id: 'pessimistic', label: 'Pessimistic' },
  { id: 'stated', label: 'Stated date' },
]

type Props = {
  portfolio: SavedPortfolio
  scenarios: SavedScenario[]
  column: CashTimelineColumn
  year?: number
  displayCurrency: DisplayCurrency
  usdToChf: number | null
  depositCtx: DepositResolveContext | null
  fmt: (v: number) => string
  side?: 'top' | 'bottom'
  currentYear?: number
  todayIso?: string
}

export function CashLiquidityTooltip({
  portfolio,
  scenarios,
  column,
  year,
  displayCurrency,
  usdToChf,
  depositCtx,
  fmt,
  side = 'top',
  currentYear = new Date().getFullYear(),
  todayIso,
}: Props) {
  const [ordering, setOrdering] = useState<CashLedgerOrderingMode>(() => getCashLedgerOrdering())

  useEffect(() => {
    const onStorage = (e: StorageEvent) => {
      if (e.key != null && e.key !== PORTFOLIO_CASH_LEDGER_ORDERING_KEY) return
      setOrdering(getCashLedgerOrdering())
    }
    window.addEventListener('storage', onStorage)
    return () => window.removeEventListener('storage', onStorage)
  }, [])

  function pickOrdering(next: CashLedgerOrderingMode) {
    setCashLedgerOrdering(next)
    setOrdering(next)
  }

  const timeline = useMemo(
    () =>
      buildCashLiquidityTimeline(portfolio, scenarios, {
        column,
        year,
        currentYear,
        todayIso,
        ctx: depositCtx,
        ordering,
        displayCurrency,
        usdToChf,
      }),
    [
      portfolio,
      scenarios,
      column,
      year,
      currentYear,
      todayIso,
      depositCtx,
      ordering,
      displayCurrency,
      usdToChf,
    ],
  )

  // `fmt` from PortfolioValueTable already runs toDisplay(USD book → displayCurrency).
  const fmtBal = (usd: number) => fmt(usd)

  return (
    <PortaledDetailTooltip
      label={timeline.title}
      align="end"
      side={side}
      trigger="▸"
      panelClassName="max-h-80"
    >
      <span className="mb-2 block text-[11px] font-medium text-white/90">{timeline.title}</span>
      <div
        className="mb-2 inline-flex w-full flex-wrap gap-0.5 rounded-md border border-white/10 p-0.5"
        role="group"
        aria-label="Cash ledger ordering"
      >
        {ORDERING_OPTIONS.map((opt) => (
          <button
            key={opt.id}
            type="button"
            className={`flex-1 rounded px-1.5 py-0.5 text-[10px] font-medium leading-tight ${
              ordering === opt.id
                ? 'bg-sky-500/20 text-sky-200'
                : 'text-white/45 hover:text-white/75'
            }`}
            aria-pressed={ordering === opt.id}
            onMouseDown={(e) => e.stopPropagation()}
            onClick={(e) => {
              e.stopPropagation()
              pickOrdering(opt.id)
            }}
          >
            {opt.label}
          </button>
        ))}
      </div>
      {timeline.firstDeficit ? (
        <span className="mb-2 block rounded border border-amber-500/35 bg-amber-500/10 px-2 py-1 text-[11px] text-amber-200">
          Liquidity shortfall on {timeline.firstDeficit.dateLabel}: −
          {fmtBal(timeline.firstDeficit.shortfallUsd)}
        </span>
      ) : null}
      <span className="mb-2 block text-[10px] leading-snug text-white/45">
        {timeline.assumptionNote}
      </span>
      <span className="mb-1.5 block border-b border-white/10 pb-1.5 text-[11px] text-white/75">
        Start {fmtBal(timeline.startBalanceUsd)}
      </span>
      {timeline.lines.length === 0 ? (
        <span className="block text-white/50">{timeline.emptyMessage}</span>
      ) : (
        <span className="block space-y-1.5">
          {timeline.lines.map((line) => (
            <span
              key={`${line.date}-${line.label}-${line.priceLabel ?? ''}`}
              className={`block border-b border-white/5 pb-1.5 last:border-0 ${
                line.isDeficit ? 'text-amber-200' : 'text-white/80'
              }`}
            >
              <span className="block text-[10px] text-white/45">{line.dateLabel}</span>
              <span className="flex items-baseline justify-between gap-2">
                <span className="min-w-0 flex-1">
                  <span className="block truncate">{line.label}</span>
                  {line.priceLabel ? (
                    <span className="block truncate text-[10px] text-white/40">
                      {line.priceLabel}
                    </span>
                  ) : null}
                </span>
                <span className="shrink-0 tabular-nums">
                  {line.needsFx
                    ? '—'
                    : formatTimelineSigned(line.signedUsd, displayCurrency, usdToChf, fmt)}
                </span>
              </span>
              <span
                className={`block text-right text-[10px] tabular-nums ${
                  line.isDeficit ? 'text-amber-300/90' : 'text-white/50'
                }`}
              >
                → {fmtBal(line.balanceAfterUsd)}
                {line.isDeficit && line.shortfallUsd != null
                  ? ` (−${fmtBal(line.shortfallUsd)} short)`
                  : ''}
              </span>
            </span>
          ))}
        </span>
      )}
      <span className="mt-2 block border-t border-white/10 pt-1.5 text-[11px] font-medium text-white/85">
        End {fmtBal(timeline.endBalanceUsd)}
      </span>
    </PortaledDetailTooltip>
  )
}