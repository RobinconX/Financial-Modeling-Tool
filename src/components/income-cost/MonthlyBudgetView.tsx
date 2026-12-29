import { useMemo, useState } from 'react'
import {
  Bar,
  CartesianGrid,
  ComposedChart,
  Line,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts'
import type {
  CashflowLine,
  CashflowScenario,
  SavingsAccount,
  WorkingBalanceDraw,
} from '../../types'
import {
  INCOME_COST_CURRENCY,
  MONTH_LABELS,
  buildMonthlySchedule,
  drawsForScenario,
  normalizeAmounts12,
  openingCashActualsRepairForMonthly,
  openingCashForMonthlyScenario,
  scenarioTotals,
} from '../../lib/incomeCost'
import type { ActualsRepairTarget } from '../../lib/history'
import { formatOpeningCashHint } from '../../lib/savings'
import { formatMoney, parseMoney } from '../../lib/format'
import { formatInputNumber } from '../common/MoneyInput'
import { FullscreenChart } from '../common/FullscreenChart'
import { FeatureGuideButton } from '../guides/FeatureGuideButton'

type Props = {
  scenario: CashflowScenario
  scenarios: CashflowScenario[]
  lines: CashflowLine[]
  draws: WorkingBalanceDraw[]
  /** Savings Cash actuals anchor when no prior-year budget scenario exists */
  savingsAccounts: SavingsAccount[]
  onUpsertDraw: (draw: WorkingBalanceDraw) => void
  onRemoveDraw: (id: string) => void
  onAddDraw: () => void
  onRepairActuals?: (repair: ActualsRepairTarget) => void
}

function formatAxis(v: number): string {
  if (!Number.isFinite(v)) return ''
  const abs = Math.abs(v)
  if (abs >= 1e6) return `${(v / 1e6).toFixed(1)}M`
  if (abs >= 1e3) return `${(v / 1e3).toFixed(0)}k`
  return String(Math.round(v))
}

const SERIES_VIS_KEY = 'grok-lab-ic-monthly-series'

/** Chart + table + summary: same names, order, and colors */
const FLOW_SERIES = [
  {
    dataKey: 'income',
    name: 'Inflow',
    kind: 'bar' as const,
    color: '#34d399',
    fillOpacity: 0.85,
  },
  {
    dataKey: 'cost',
    name: 'Outflow',
    kind: 'bar' as const,
    color: '#fbbf24',
    fillOpacity: 0.8,
  },
  {
    dataKey: 'balance',
    name: 'Balance',
    kind: 'line' as const,
    color: '#38bdf8',
  },
  {
    dataKey: 'draw',
    name: 'Draws',
    kind: 'bar' as const,
    color: '#f472b6',
    fillOpacity: 0.85,
  },
  {
    dataKey: 'balanceAfterDraws',
    name: 'After draws',
    kind: 'line' as const,
    color: '#a78bfa',
    dash: '5 4',
  },
] as const

type SeriesId = (typeof FLOW_SERIES)[number]['dataKey']
type SeriesVisible = Record<SeriesId, boolean>

const ALL_SERIES_ON: SeriesVisible = {
  income: true,
  cost: true,
  balance: true,
  draw: true,
  balanceAfterDraws: true,
}

const TOOLTIP_ORDER: readonly string[] = FLOW_SERIES.map((s) => s.name)

function readSeriesVisible(): SeriesVisible {
  try {
    const raw = localStorage.getItem(SERIES_VIS_KEY)
    if (!raw) return { ...ALL_SERIES_ON }
    const parsed: unknown = JSON.parse(raw)
    if (!parsed || typeof parsed !== 'object') return { ...ALL_SERIES_ON }
    const rec = parsed as Record<string, unknown>
    const next = { ...ALL_SERIES_ON }
    for (const s of FLOW_SERIES) {
      if (rec[s.dataKey] === false) next[s.dataKey] = false
    }
    return next
  } catch {
    return { ...ALL_SERIES_ON }
  }
}

function writeSeriesVisible(v: SeriesVisible) {
  try {
    localStorage.setItem(SERIES_VIS_KEY, JSON.stringify(v))
  } catch {
    /* ignore */
  }
}

type TipPayloadItem = {
  name?: string
  value?: number | string
  color?: string
  dataKey?: string | number
}

function MonthlyFlowTooltip({
  active,
  payload,
  label,
}: {
  active?: boolean
  payload?: TipPayloadItem[]
  label?: string
}) {
  if (!active || !payload?.length) return null
  const byName = new Map(
    payload.map((p) => [String(p.name ?? p.dataKey ?? ''), p]),
  )
  const ordered = TOOLTIP_ORDER.map((n) => byName.get(n)).filter(
    (p): p is TipPayloadItem => p != null,
  )
  // Any unexpected series last
  for (const p of payload) {
    const n = String(p.name ?? p.dataKey ?? '')
    if (!TOOLTIP_ORDER.includes(n)) ordered.push(p)
  }
  return (
    <div className="rounded-lg border border-white/10 bg-[#121820] px-3 py-2 text-xs shadow-xl">
      <div className="mb-1.5 font-medium text-white/70">{label}</div>
      <div className="space-y-1">
        {ordered.map((p) => {
          const name = String(p.name ?? p.dataKey ?? '')
          const color = p.color ?? '#94a3b8'
          return (
            <div
              key={name}
              className="flex items-center justify-between gap-4"
            >
              <span className="inline-flex items-center gap-1.5 text-white/60">
                <span
                  className="h-2 w-2 shrink-0 rounded-sm"
                  style={{ background: color }}
                />
                {name}
              </span>
              <span className="tabular-nums text-white/90">
                {formatMoney(Number(p.value) || 0, INCOME_COST_CURRENCY)}
              </span>
            </div>
          )
        })}
      </div>
    </div>
  )
}

function SeriesLegend({
  visible,
  onToggle,
}: {
  visible: SeriesVisible
  onToggle: (id: SeriesId) => void
}) {
  return (
    <div
      className="flex flex-wrap justify-center gap-x-3 gap-y-1 pt-2"
      role="group"
      aria-label="Chart series"
    >
      {FLOW_SERIES.map((s) => {
        const on = visible[s.dataKey]
        return (
          <button
            key={s.dataKey}
            type="button"
            role="switch"
            aria-checked={on}
            title={on ? `Hide ${s.name}` : `Show ${s.name}`}
            className={`inline-flex items-center gap-1.5 text-[11px] transition ${
              on ? 'text-white/70 hover:text-white' : 'text-white/30 hover:text-white/50'
            }`}
            onClick={() => onToggle(s.dataKey)}
          >
            <span
              className={
                s.kind === 'line'
                  ? 'h-0.5 w-3 shrink-0 rounded-sm'
                  : 'h-2 w-2 shrink-0 rounded-sm'
              }
              style={{ background: s.color, opacity: on ? 1 : 0.35 }}
            />
            {s.name}
          </button>
        )
      })}
    </div>
  )
}

function MonthlyFlowChart({
  schedule,
  seriesOn,
  onToggleSeries,
  fillContainer = false,
}: {
  schedule: ReturnType<typeof buildMonthlySchedule>
  seriesOn: SeriesVisible
  onToggleSeries: (id: SeriesId) => void
  fillContainer?: boolean
}) {
  const hasAnyCash = schedule.some(
    (p) => p.income > 0 || p.cost > 0 || p.draw > 0,
  )
  const visible = FLOW_SERIES.filter((s) => seriesOn[s.dataKey])
  const showBars = visible.some((s) => s.kind === 'bar')
  const showLines = visible.some((s) => s.kind === 'line')
  return (
    <div
      className={
        fillContainer ? 'flex h-full min-h-0 w-full flex-col' : 'w-full'
      }
    >
      <div
        className={
          fillContainer ? 'min-h-0 w-full flex-1' : 'h-80 w-full min-h-[20rem]'
        }
      >
        {!hasAnyCash ? (
          <div className="flex h-full items-center justify-center text-sm text-white/40">
            Add income, costs, or draws to see the monthly path
          </div>
        ) : visible.length === 0 ? (
          <div className="flex h-full items-center justify-center text-sm text-white/40">
            Click a series below to show it
          </div>
        ) : (
          <ResponsiveContainer
            width="100%"
            height="100%"
            minHeight={fillContainer ? 280 : undefined}
          >
            <ComposedChart
              data={schedule}
              margin={{ top: 8, right: 12, left: 4, bottom: 4 }}
            >
              <CartesianGrid stroke="rgba(255,255,255,0.06)" vertical={false} />
              <XAxis
                dataKey="label"
                tick={{ fill: 'rgba(232,238,245,0.45)', fontSize: 11 }}
                tickLine={false}
                axisLine={{ stroke: 'rgba(255,255,255,0.08)' }}
              />
              {showBars ? (
                <YAxis
                  yAxisId="flow"
                  tick={{ fill: 'rgba(232,238,245,0.4)', fontSize: 10 }}
                  tickLine={false}
                  axisLine={false}
                  width={48}
                  tickFormatter={formatAxis}
                />
              ) : null}
              {showLines ? (
                <YAxis
                  yAxisId="bal"
                  orientation="right"
                  tick={{ fill: 'rgba(232,238,245,0.35)', fontSize: 10 }}
                  tickLine={false}
                  axisLine={false}
                  width={48}
                  tickFormatter={formatAxis}
                />
              ) : null}
              <Tooltip content={<MonthlyFlowTooltip />} />
              {visible.map((s) =>
                s.kind === 'bar' ? (
                  <Bar
                    key={s.dataKey}
                    yAxisId="flow"
                    dataKey={s.dataKey}
                    name={s.name}
                    fill={s.color}
                    fillOpacity={s.fillOpacity}
                    radius={[3, 3, 0, 0]}
                    isAnimationActive={false}
                  />
                ) : (
                  <Line
                    key={s.dataKey}
                    yAxisId="bal"
                    type="monotone"
                    dataKey={s.dataKey}
                    name={s.name}
                    stroke={s.color}
                    strokeWidth={2}
                    strokeDasharray={'dash' in s ? s.dash : undefined}
                    dot={{ r: 3, fill: s.color }}
                    isAnimationActive={false}
                  />
                ),
              )}
            </ComposedChart>
          </ResponsiveContainer>
        )}
      </div>
      {hasAnyCash ? (
        <SeriesLegend visible={seriesOn} onToggle={onToggleSeries} />
      ) : null}
    </div>
  )
}

function DrawsEditor({
  draws,
  onUpsertDraw,
  onRemoveDraw,
  onAddDraw,
}: {
  draws: WorkingBalanceDraw[]
  onUpsertDraw: (draw: WorkingBalanceDraw) => void
  onRemoveDraw: (id: string) => void
  onAddDraw: () => void
}) {
  const rows = [...draws].sort(
    (a, b) => a.sortOrder - b.sortOrder || a.name.localeCompare(b.name),
  )

  return (
    <div className="panel space-y-3">
      <div className="section-header">
        <div>
          <p className="section-kicker">Draws</p>
          <div className="mt-0.5 flex items-center gap-1.5">
            <h3 className="section-title">Working balance</h3>
</div>
        </div>
        <button type="button" className="btn-ghost !py-1 !text-xs" onClick={onAddDraw}>
          + Draw
        </button>
      </div>

      {rows.length === 0 ? (
        <p className="py-3 text-center text-xs text-white/40">No draws yet.</p>
      ) : (
        <div className="table-shell">
          <table className="w-max min-w-full border-collapse text-left text-xs">
            <colgroup>
              <col className="w-[9.5rem]" />
              {MONTH_LABELS.map((m) => (
                <col key={m} className="w-[4.25rem]" />
              ))}
              <col className="w-[5.5rem]" />
              <col className="w-8" />
            </colgroup>
            <thead className="text-[10px] uppercase tracking-wider text-white/45">
              <tr>
                <th className="sticky left-0 z-10 border-b border-white/10 bg-[#0b0f14] px-2 py-2 text-left font-medium">
                  Position
                </th>
                {MONTH_LABELS.map((m) => (
                  <th
                    key={m}
                    className="border-b border-white/10 px-1 py-2 text-center font-medium"
                  >
                    {m}
                  </th>
                ))}
                <th className="border-b border-white/10 px-2 py-2 text-right font-medium">
                  Total
                </th>
                <th className="border-b border-white/10 px-1 py-2" />
              </tr>
            </thead>
            <tbody>
              {rows.map((draw) => {
                const amounts = normalizeAmounts12(draw.amounts)
                const total = amounts.reduce((s, n) => s + n, 0)
                return (
                  <tr key={draw.id} className="border-t border-white/5">
                    <td className="sticky left-0 z-10 bg-[#0b0f14] px-2 py-1.5 align-middle">
                      <input
                        className="input box-border !w-full !min-w-0 !py-1 !text-xs"
                        placeholder="e.g. Vacation"
                        value={draw.name}
                        onChange={(e) =>
                          onUpsertDraw({ ...draw, name: e.target.value })
                        }
                      />
                    </td>
                    {amounts.map((amt, i) => (
                      <td key={i} className="px-1 py-1.5 align-middle">
                        <input
                          className="input box-border !w-full !min-w-0 !px-1 !py-1 !text-[11px] text-right tabular-nums"
                          inputMode="decimal"
                          placeholder="—"
                          defaultValue={
                            amt > 0 ? formatInputNumber(amt, 2) : ''
                          }
                          key={`${draw.id}-${i}-${amt}`}
                          onBlur={(e) => {
                            const raw = e.target.value.trim()
                            const next = [...normalizeAmounts12(draw.amounts)]
                            if (!raw) {
                              next[i] = 0
                            } else {
                              const v = parseMoney(raw)
                              if (v == null || v < 0) return
                              next[i] = v
                            }
                            onUpsertDraw({ ...draw, amounts: next })
                          }}
                        />
                      </td>
                    ))}
                    <td className="px-2 py-1.5 text-right align-middle tabular-nums text-white/60">
                      {total > 0
                        ? formatMoney(total, INCOME_COST_CURRENCY)
                        : '—'}
                    </td>
                    <td className="px-1 py-1.5 text-center align-middle">
                      <button
                        type="button"
                        className="text-[11px] text-white/35 hover:text-red-300"
                        onClick={() => onRemoveDraw(draw.id)}
                      >
                        ✕
                      </button>
                    </td>
                  </tr>
                )
              })}
            </tbody>
          </table>
        </div>
      )}
    </div>
  )
}

export function MonthlyBudgetView({
  scenario,
  scenarios,
  lines,
  draws,
  savingsAccounts,
  onUpsertDraw,
  onRemoveDraw,
  onAddDraw,
  onRepairActuals,
}: Props) {
  const [seriesOn, setSeriesOn] = useState<SeriesVisible>(readSeriesVisible)
  const scenarioDraws = useMemo(
    () => drawsForScenario(draws, scenario.id),
    [draws, scenario.id],
  )
  const priorYear = scenario.year - 1
  const openingCashMeta = useMemo(
    () =>
      openingCashForMonthlyScenario(
        scenarios,
        lines,
        draws,
        savingsAccounts,
        scenario.year,
      ),
    [scenarios, lines, draws, savingsAccounts, scenario.year],
  )
  const openingCash = openingCashMeta.balance
  const openingCashHint = openingCashMeta.hint
    ? formatOpeningCashHint(openingCashMeta.hint)
    : undefined
  const openingCashSourceHint = openingCashMeta.sourceHint
  const openingCashRepair = useMemo(
    () => openingCashActualsRepairForMonthly(scenarios, savingsAccounts, scenario.year),
    [scenarios, savingsAccounts, scenario.year],
  )
  const schedule = useMemo(
    () => buildMonthlySchedule(lines, scenario.id, draws, openingCash),
    [lines, scenario.id, draws, openingCash],
  )
  const totals = useMemo(
    () => scenarioTotals(lines, scenario.id),
    [lines, scenario.id],
  )
  const yearEndWorking = schedule[11]?.balance ?? 0
  const yearEndAfterDraws = schedule[11]?.balanceAfterDraws ?? 0
  const drawsYearTotal = schedule.reduce((s, r) => s + r.draw, 0)

  return (
    <div className="space-y-8">
      <div className="panel space-y-3">
        <div className="section-header">
          <div>
            <p className="section-kicker">Summary</p>
            <div className="mt-0.5 flex items-center gap-1.5">
              <h3 className="section-title">
                {scenario.year}
                <span className="ml-2 font-normal text-white/40">· monthly</span>
              </h3>
              <FeatureGuideButton id="income-cost.monthly" />
            </div>
          </div>
</div>
        <div className="grid grid-cols-2 gap-x-4 gap-y-3 sm:grid-cols-3 lg:grid-cols-6">
          <Meta
            label={`Opening cash (Dec ${priorYear})`}
            value={formatMoney(openingCash, INCOME_COST_CURRENCY)}
            accent="text-sky-300/90"
            hint={openingCashHint}
            sourceHint={openingCashSourceHint}
            hintRepair={
              openingCashRepair && openingCashHint && onRepairActuals
                ? { repair: openingCashRepair, onClick: onRepairActuals }
                : undefined
            }
          />
          <Meta
            label="Annual income"
            value={formatMoney(totals.incomeYearly, INCOME_COST_CURRENCY)}
            accent="text-emerald-300/90"
          />
          <Meta
            label="Annual cost"
            value={formatMoney(totals.costYearly, INCOME_COST_CURRENCY)}
            accent="text-amber-200/90"
          />
          <Meta
            label="Annual net"
            value={formatMoney(totals.netYearly, INCOME_COST_CURRENCY)}
            accent={totals.netYearly >= 0 ? 'text-white/90' : 'text-red-300'}
          />
          <Meta
            label="Year-end balance"
            value={formatMoney(yearEndWorking, INCOME_COST_CURRENCY)}
            accent={yearEndWorking >= 0 ? 'text-sky-300/90' : 'text-red-300'}
          />
          <Meta
            label="After draws (Dec)"
            value={formatMoney(yearEndAfterDraws, INCOME_COST_CURRENCY)}
            accent={yearEndAfterDraws >= 0 ? 'text-violet-300/90' : 'text-red-300'}
          />
        </div>
      </div>

      <div className="panel space-y-3">
        <div>
          <p className="section-kicker">Chart</p>
          <h3 className="section-title mt-0.5">
            {scenario.year}
            <span className="ml-2 font-normal text-white/40">· monthly cash flow</span>
          </h3>
        </div>
        <FullscreenChart title={`${scenario.year} · monthly cash flow`}>
          <MonthlyFlowChart
            schedule={schedule}
            seriesOn={seriesOn}
            onToggleSeries={(id) => {
              setSeriesOn((prev) => {
                const next = { ...prev, [id]: !prev[id] }
                writeSeriesVisible(next)
                return next
              })
            }}
          />
        </FullscreenChart>
      </div>

      <div className="table-shell">
        <table className="min-w-[560px] text-sm">
          <thead className="text-[11px] uppercase tracking-wider text-white/45">
            <tr className="border-b border-white/10">
              <th className="px-3 py-2 font-medium">Month</th>
              <th className="px-3 py-2 text-right font-medium">Inflow</th>
              <th className="px-3 py-2 text-right font-medium">Outflow</th>
              <th className="px-3 py-2 text-right font-medium">Net</th>
              <th className="px-3 py-2 text-right font-medium">Balance</th>
              <th className="px-3 py-2 text-right font-medium">Draws</th>
              <th className="px-3 py-2 text-right font-medium">After draws</th>
            </tr>
          </thead>
          <tbody>
            {schedule.map((row) => (
              <tr key={row.month} className="border-t border-white/5 text-white/85">
                <td className="px-3 py-1.5 tabular-nums">{row.label}</td>
                <td className="px-3 py-1.5 text-right tabular-nums text-emerald-300/90">
                  {formatMoney(row.income, INCOME_COST_CURRENCY)}
                </td>
                <td className="px-3 py-1.5 text-right tabular-nums text-amber-200/90">
                  {formatMoney(row.cost, INCOME_COST_CURRENCY)}
                </td>
                <td
                  className={`px-3 py-1.5 text-right tabular-nums ${
                    row.net >= 0 ? 'text-white/80' : 'text-red-300/90'
                  }`}
                >
                  {formatMoney(row.net, INCOME_COST_CURRENCY)}
                </td>
                <td
                  className={`px-3 py-1.5 text-right font-medium tabular-nums ${
                    row.balance >= 0 ? 'text-sky-300/90' : 'text-red-300'
                  }`}
                >
                  {formatMoney(row.balance, INCOME_COST_CURRENCY)}
                </td>
                <td className="px-3 py-1.5 text-right tabular-nums text-pink-300/90">
                  {row.draw > 0
                    ? formatMoney(row.draw, INCOME_COST_CURRENCY)
                    : '—'}
                </td>
                <td
                  className={`px-3 py-1.5 text-right font-medium tabular-nums ${
                    row.balanceAfterDraws >= 0 ? 'text-violet-300/90' : 'text-red-300'
                  }`}
                >
                  {formatMoney(row.balanceAfterDraws, INCOME_COST_CURRENCY)}
                </td>
              </tr>
            ))}
          </tbody>
          <tfoot>
            <tr className="border-t border-white/10 text-xs font-medium text-white/70">
              <td className="px-3 py-2">Year total / end</td>
              <td className="px-3 py-2 text-right tabular-nums text-emerald-300/90">
                {formatMoney(
                  schedule.reduce((s, r) => s + r.income, 0),
                  INCOME_COST_CURRENCY,
                )}
              </td>
              <td className="px-3 py-2 text-right tabular-nums text-amber-200/90">
                {formatMoney(
                  schedule.reduce((s, r) => s + r.cost, 0),
                  INCOME_COST_CURRENCY,
                )}
              </td>
              <td className="px-3 py-2 text-right tabular-nums">
                {formatMoney(
                  schedule.reduce((s, r) => s + r.net, 0),
                  INCOME_COST_CURRENCY,
                )}
              </td>
              <td className="px-3 py-2 text-right tabular-nums text-sky-300/90">
                {formatMoney(yearEndWorking, INCOME_COST_CURRENCY)}
              </td>
              <td className="px-3 py-2 text-right tabular-nums text-pink-300/90">
                {formatMoney(drawsYearTotal, INCOME_COST_CURRENCY)}
              </td>
              <td className="px-3 py-2 text-right tabular-nums text-violet-300/90">
                {formatMoney(yearEndAfterDraws, INCOME_COST_CURRENCY)}
              </td>
            </tr>
          </tfoot>
        </table>
      </div>

      <DrawsEditor
        draws={scenarioDraws}
        onUpsertDraw={onUpsertDraw}
        onRemoveDraw={onRemoveDraw}
        onAddDraw={onAddDraw}
      />

      {drawsYearTotal > 0 && (
        <p className="text-[11px] text-pink-300/80">
          Draws this year: {formatMoney(drawsYearTotal, INCOME_COST_CURRENCY)}
        </p>
      )}
    </div>
  )
}

function Meta({
  label,
  value,
  accent,
  hint,
  sourceHint,
  hintRepair,
}: {
  label: string
  value: string
  accent?: string
  hint?: string
  sourceHint?: string
  hintRepair?: {
    repair: ActualsRepairTarget
    onClick: (repair: ActualsRepairTarget) => void
  }
}) {
  return (
    <div className="min-w-0">
      <div className="text-[10px] uppercase tracking-wider text-white/40">{label}</div>
      <div className={`truncate text-sm font-semibold tabular-nums ${accent ?? 'text-white/90'}`}>
        {value}
      </div>
      {hint ? (
        hintRepair ? (
          <button
            type="button"
            className="mt-0.5 text-left text-[10px] leading-snug text-amber-300/85 transition hover:text-amber-200"
            role="status"
            title={`Open Savings Actuals · ${hintRepair.repair.periodKey}`}
            onClick={() => hintRepair.onClick(hintRepair.repair)}
          >
            {hint}
          </button>
        ) : (
          <p className="mt-0.5 text-[10px] leading-snug text-amber-300/85" role="status">
            {hint}
          </p>
        )
      ) : sourceHint ? (
        <p className="mt-0.5 text-[10px] leading-snug text-white/35" role="status">
          {sourceHint}
        </p>
      ) : null}
    </div>
  )
}
