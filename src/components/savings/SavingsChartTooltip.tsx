import { formatMoney } from '../../lib/format'
import { sortGoalGapChartTooltipPayload } from '../../lib/goalGap'
import {
  colorForSavingsAccountIndex,
  SAVINGS_CURRENCY,
  type ChartRow,
} from '../../lib/savings'

export type SavingsChartTooltipPayloadItem = {
  dataKey?: string | number
  name?: string
  value?: number | string | null
  payload?: ChartRow
}

export type SavingsChartTooltipRow = {
  dataKey: string
  label: string
  color: string
  value: number
}

export function buildSavingsChartTooltipRows(
  payload: readonly SavingsChartTooltipPayloadItem[],
  nameById: ReadonlyMap<string, string>,
  accountIndexById: ReadonlyMap<string, number>,
): SavingsChartTooltipRow[] {
  return sortGoalGapChartTooltipPayload(payload)
    .filter((p) => {
      const n = Number(p.value)
      return Number.isFinite(n) && n !== 0
    })
    .map((p) => {
      const dataKey = String(p.dataKey ?? '')
      const idx = accountIndexById.get(dataKey) ?? 0
      return {
        dataKey,
        label: nameById.get(dataKey) ?? String(p.name ?? dataKey),
        color: colorForSavingsAccountIndex(idx),
        value: Number(p.value),
      }
    })
}

export function SavingsChartTooltip({
  active,
  payload,
  label,
  nameById,
  accountIndexById,
}: {
  active?: boolean
  payload?: readonly SavingsChartTooltipPayloadItem[]
  label?: string | number
  nameById: ReadonlyMap<string, string>
  accountIndexById: ReadonlyMap<string, number>
}) {
  if (!active || !payload?.length) return null
  const row = payload[0]?.payload as ChartRow | undefined
  const kind = row?.kind
  const isNow = row?.isNow === true
  const rows = buildSavingsChartTooltipRows(payload, nameById, accountIndexById)
  const total = payload.reduce((s, p) => s + (Number(p.value) || 0), 0)

  return (
    <div className="rounded-xl border border-white/10 bg-[#121820] px-3 py-2 text-xs shadow-xl">
      <div className="flex items-center gap-2 font-semibold text-white">
        <span>{isNow ? 'Now' : String(label ?? '')}</span>
        {isNow ? (
          <span className="rounded bg-sky-500/20 px-1.5 py-0.5 text-[10px] font-medium text-sky-300/90">
            Live
          </span>
        ) : kind === 'projected' ? (
          <span className="rounded bg-white/10 px-1.5 py-0.5 text-[10px] font-medium text-white/50">
            Projected
          </span>
        ) : (
          <span className="rounded bg-emerald-500/15 px-1.5 py-0.5 text-[10px] font-medium text-emerald-400/80">
            Actual
          </span>
        )}
      </div>
      <div className="mt-1.5 space-y-0.5">
        {rows.map((r) => (
          <div key={r.dataKey} className="flex justify-between gap-4">
            <span className="inline-flex min-w-0 items-center gap-1.5 text-white/55">
              <span
                className="h-2.5 w-2.5 shrink-0 rounded-sm"
                style={{ background: r.color }}
              />
              <span className="truncate">{r.label}</span>
            </span>
            <span className="shrink-0 tabular-nums text-white/85">
              {formatMoney(r.value, SAVINGS_CURRENCY)}
            </span>
          </div>
        ))}
      </div>
      <div className="mt-1.5 flex justify-between border-t border-white/10 pt-1.5 font-medium">
        <span className="text-white/50">Total</span>
        <span className="tabular-nums text-emerald-400/90">
          {formatMoney(total, SAVINGS_CURRENCY)}
        </span>
      </div>
    </div>
  )
}