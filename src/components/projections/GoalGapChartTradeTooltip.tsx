import { formatPercent, formatPrice } from '../../lib/format'
import {
  comparablesTradeMetricLabel,
  tradesForComparablesTooltip,
  type ComparablesTradeMarker,
} from '../../lib/comparablesTradeChart'
import {
  sortGoalGapChartTooltipPayload,
  TARGET_CAGR_LINE_COLOR,
  TARGET_CAGR_SERIES_KEY,
  type GoalPathMetric,
} from '../../lib/goalGap'
import {
  tradeMarkerActionColor,
  tradeMarkerActionLabel,
  tradeMarkerContractLabel,
  tradeMarkerQuantityUnit,
} from '../../lib/tradeMarkerDisplay'

type PayloadItem = {
  dataKey?: string | number
  name?: string
  value?: number | string | null
  color?: string
}

export function GoalGapChartTradeTooltip({
  active,
  label,
  payload,
  metric,
  targetSeriesName,
  valueLabel,
  tradeMarkers,
  showTrades,
}: {
  active?: boolean
  label?: string | number
  payload?: PayloadItem[]
  metric: GoalPathMetric
  targetSeriesName: string
  valueLabel: string
  tradeMarkers: ComparablesTradeMarker[]
  showTrades: boolean
}) {
  if (!active || !payload?.length) return null
  const dateLabel = label != null ? String(label) : ''
  const trades =
    showTrades && tradeMarkers.length > 0
      ? tradesForComparablesTooltip(label, tradeMarkers)
      : []
  return (
    <div className="rounded-xl border border-white/10 bg-[#121820] px-3 py-2 text-xs shadow-xl">
      <div className="mb-1.5 font-medium text-white/70">{dateLabel}</div>
      <div className="space-y-1">
        {sortGoalGapChartTooltipPayload(payload).map((p) => {
          const n =
            typeof p.value === 'number' ? p.value : Number(p.value ?? NaN)
          const name = String(p.name ?? p.dataKey ?? '')
          const isTarget =
            p.dataKey === TARGET_CAGR_SERIES_KEY || name === targetSeriesName
          const seriesLabel = isTarget
            ? targetSeriesName
            : `${name} · ${valueLabel}`
          const dotColor =
            p.color ?? (isTarget ? TARGET_CAGR_LINE_COLOR : '#94a3b8')
          return (
            <div key={String(p.dataKey)} className="flex justify-between gap-4">
              <span className="inline-flex min-w-0 items-center gap-1.5 text-white/60">
                <span
                  className="h-2 w-2 shrink-0 rounded-full"
                  style={{ background: dotColor }}
                />
                <span className="truncate">{seriesLabel}</span>
              </span>
              <span className="shrink-0 tabular-nums text-white/85">
                {formatPercent(n)}
              </span>
            </div>
          )
        })}
      </div>
      {trades.length > 0 ? (
        <div className="mt-2 space-y-1.5 border-t border-white/10 pt-2">
          <p className="text-[10px] font-semibold uppercase tracking-wide text-white/40">
            Trades ({comparablesTradeMetricLabel(metric)})
          </p>
          {trades.map((m) => {
            const actionTone = tradeMarkerActionColor(m)
            const px = formatPrice(m.price, m.currency ?? 'USD')
            const unit = tradeMarkerQuantityUnit(m)
            const title = tradeMarkerContractLabel(m)
            const action = tradeMarkerActionLabel(m)
            return (
              <div key={m.id} className="flex flex-col gap-0.5">
                <div className="flex items-center justify-between gap-3">
                  <span className="font-medium text-white/85">{title}</span>
                  <span style={{ color: actionTone }} className="text-right">
                    {action}
                  </span>
                </div>
                <div className="tabular-nums text-white/75">
                  {m.tradeDate !== m.chartDate
                    ? `${m.tradeDate} (on ${m.chartDate}) · `
                    : null}
                  {m.shares} {unit} @ {px}
                </div>
              </div>
            )
          })}
        </div>
      ) : null}
    </div>
  )
}