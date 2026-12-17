import { useMemo } from 'react'
import type { DisplayCurrency, SavedPortfolio, SavedScenario } from '../../types'
import { InlineDetailTooltip } from '../common/InlineDetailTooltip'
import { toDisplay } from '../../lib/fx'
import {
  buildCashLiquidityTimeline,
  formatTimelineSigned,
  type CashTimelineColumn,
} from '../../lib/portfolioCashTimeline'
import type { DepositResolveContext } from '../../lib/portfolio'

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
  const timeline = useMemo(
    () =>
      buildCashLiquidityTimeline(portfolio, scenarios, {
        column,
        year,
        currentYear,
        todayIso,
        ctx: depositCtx,
      }),
    [portfolio, scenarios, column, year, currentYear, todayIso, depositCtx],
  )

  const fmtBal = (usd: number) => fmt(toDisplay(usd, displayCurrency, usdToChf))

  return (
    <InlineDetailTooltip
      label={timeline.title}
      align="end"
      side={side}
      trigger="▸"
      panelClassName="!w-[min(22rem,calc(100vw-2rem))] max-h-80 overflow-y-auto !z-[200]"
    >
      <span className="mb-2 block text-[11px] font-medium text-white/90">{timeline.title}</span>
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
              key={`${line.date}-${line.label}`}
              className={`block border-b border-white/5 pb-1.5 last:border-0 ${
                line.isDeficit ? 'text-amber-200' : 'text-white/80'
              }`}
            >
              <span className="block text-[10px] text-white/45">{line.dateLabel}</span>
              <span className="flex items-baseline justify-between gap-2">
                <span className="min-w-0 flex-1 truncate">{line.label}</span>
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
    </InlineDetailTooltip>
  )
}