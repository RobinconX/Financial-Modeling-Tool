import { useCallback, useEffect, useMemo, useState } from 'react'
import type { PortfolioActualsState, SavedPortfolio, SavingsAccount } from '../../types'
import type { PortfolioActualsMode } from '../../lib/portfolioActualsMode'
import { fetchFxRateClient } from '../../lib/fx'
import { formatMoney, formatPercent } from '../../lib/format'
import {
  buildHistoryChart,
  buildHistoryTable,
  collectHistorySeries,
  formatCompletenessHint,
  historyAttentionPeriodKey,
  historySnapshot,
  repairTargetForHistorySeries,
  seriesCompleteness,
  type ActualsRepairTarget,
  type HistoryCompleteness,
  type HistoryResolution,
  type HistorySeries,
} from '../../lib/history'
import { clearHistoryFocus, readHistoryFocus } from '../../lib/historyFocus'
import { parsePeriodKey } from '../../lib/savings'
import { useChartAnnotations } from '../../hooks/useChartAnnotations'
import { useGoals } from '../../hooks/useGoals'
import { readShowGoals, writeShowGoals } from '../../lib/goals'
import { FullscreenChart } from '../common/FullscreenChart'
import { ChartGoals } from '../common/ChartGoals'
import { ChartNotes } from '../common/ChartNotes'
import { HistoryChart, type HistoryChartKind, type HistoryChartSplit } from './HistoryChart'
import { FeatureGuideButton } from '../guides/FeatureGuideButton'
import { useGuideTeleport } from '../guides/useGuideTeleport'

const INCLUDED_KEY = 'grok-lab-history-series'
const RES_KEY = 'grok-lab-history-resolution'
const KIND_KEY = 'grok-lab-history-chart-kind'
const SPLIT_KEY = 'grok-lab-history-chart-split'

type Props = {
  portfolios: SavedPortfolio[]
  savingsAccounts: SavingsAccount[]
  portfolioActuals?: PortfolioActualsState | null
  portfolioActualsMode?: PortfolioActualsMode
  onRepairActuals?: (repair: ActualsRepairTarget) => void
}

function readJsonIds(): string[] | null {
  try {
    const raw = localStorage.getItem(INCLUDED_KEY)
    if (!raw) return null
    const parsed: unknown = JSON.parse(raw)
    if (!Array.isArray(parsed)) return null
    return parsed.filter((x): x is string => typeof x === 'string')
  } catch {
    return null
  }
}

function readRes(): HistoryResolution {
  try {
    const v = localStorage.getItem(RES_KEY)
    if (v === 'yearly' || v === 'monthly') return v
  } catch {
    /* ignore */
  }
  return 'monthly'
}

function readKind(): HistoryChartKind {
  try {
    if (localStorage.getItem(KIND_KEY) === 'stacked') return 'stacked'
  } catch {
    /* ignore */
  }
  return 'line'
}

function readSplit(): HistoryChartSplit {
  try {
    if (localStorage.getItem(SPLIT_KEY) === 'assets') return 'assets'
  } catch {
    /* ignore */
  }
  return 'total'
}

export function HistoryView({
  portfolios,
  savingsAccounts,
  portfolioActuals = null,
  portfolioActualsMode = 'shared',
  onRepairActuals,
}: Props) {
  const [usdToChf, setUsdToChf] = useState<number | null>(null)
  const [fxError, setFxError] = useState<string | null>(null)
  const [resolution, setResolution] = useState<HistoryResolution>(readRes)
  const [kind, setKind] = useState<HistoryChartKind>(readKind)
  const [split, setSplit] = useState<HistoryChartSplit>(readSplit)
  const [includedOverride, setIncludedOverride] = useState<string[] | null>(() => readJsonIds())
  const [fromDraft, setFromDraft] = useState('')
  const [toDraft, setToDraft] = useState('')
  const [fromYear, setFromYear] = useState<number | null>(null)
  const [toYear, setToYear] = useState<number | null>(null)
  const [sort, setSort] = useState<'latest' | 'yoy'>('latest')
  const [focusSeriesId, setFocusSeriesId] = useState<string | null>(null)
  const {
    annotations,
    error: notesError,
    addAnnotation,
    updateAnnotation,
    removeAnnotation,
  } = useChartAnnotations()
  const { goals, error: goalsError, addGoal, updateGoal, removeGoal } = useGoals()
  const [showGoals, setShowGoals] = useState(() => readShowGoals())

  const loadFx = useCallback(async () => {
    setFxError(null)
    try {
      const q = await fetchFxRateClient('USD', 'CHF')
      setUsdToChf(q.rate)
    } catch (err) {
      setFxError(err instanceof Error ? err.message : 'FX unavailable')
    }
  }, [])

  useEffect(() => {
    void loadFx()
  }, [loadFx])

  const allSeries = useMemo(
    () =>
      collectHistorySeries(
        portfolios,
        savingsAccounts,
        usdToChf,
        portfolioActuals,
        portfolioActualsMode,
      ),
    [portfolios, savingsAccounts, usdToChf, portfolioActuals, portfolioActualsMode],
  )

  useEffect(() => {
    const focus = readHistoryFocus()
    if (!focus) return
    clearHistoryFocus()
    const known = allSeries.some((s) => s.id === focus.seriesId)
    if (!known) return

    setIncludedOverride((prev) => {
      const base = prev ?? allSeries.map((s) => s.id)
      if (base.includes(focus.seriesId)) return prev
      return [...base, focus.seriesId]
    })

    if (focus.periodKey) {
      const parsed =
        parsePeriodKey(focus.periodKey) ??
        (/^\d{4}$/.test(focus.periodKey)
          ? { year: Number(focus.periodKey), month: 12 }
          : null)
      if (parsed) {
        if (focus.periodKey.includes('-')) setResolution('monthly')
        setFromYear((cur) => (cur == null ? parsed.year : Math.min(cur, parsed.year)))
        setToYear((cur) => (cur == null ? parsed.year : Math.max(cur, parsed.year)))
        setFromDraft(String(parsed.year))
        setToDraft(String(parsed.year))
      }
    }

    setFocusSeriesId(focus.seriesId)
    const scrollTimer = window.setTimeout(() => {
      const el = document.querySelector(`[data-history-series="${focus.seriesId}"]`)
      el?.scrollIntoView({ behavior: 'smooth', block: 'nearest' })
    }, 80)
    const clearTimer = window.setTimeout(() => setFocusSeriesId(null), 3200)
    return () => {
      window.clearTimeout(scrollTimer)
      window.clearTimeout(clearTimer)
    }
  }, [allSeries])

  const includedIds = useMemo(() => {
    const allIds = allSeries.map((s) => s.id)
    if (includedOverride == null) return new Set(allIds)
    return new Set(includedOverride.filter((id) => allIds.includes(id)))
  }, [allSeries, includedOverride])

  const included = useMemo(
    () => allSeries.filter((s) => includedIds.has(s.id)),
    [allSeries, includedIds],
  )

  const dataYears = useMemo(() => {
    const ys = new Set<number>()
    for (const s of allSeries) {
      for (const p of s.points) ys.add(p.year)
    }
    return [...ys].sort((a, b) => a - b)
  }, [allSeries])

  const rangeFrom = fromYear ?? dataYears[0] ?? new Date().getFullYear()
  const rangeTo = toYear ?? dataYears[dataYears.length - 1] ?? new Date().getFullYear()

  useEffect(() => {
    if (fromDraft || toDraft) return
    if (dataYears.length === 0) return
    setFromDraft(String(dataYears[0]))
    setToDraft(String(dataYears[dataYears.length - 1]))
  }, [dataYears, fromDraft, toDraft])

  useEffect(() => {
    writeShowGoals(showGoals)
  }, [showGoals])

  useEffect(() => {
    try {
      localStorage.setItem(RES_KEY, resolution)
      localStorage.setItem(KIND_KEY, kind)
      localStorage.setItem(SPLIT_KEY, split)
      localStorage.setItem(INCLUDED_KEY, JSON.stringify([...includedIds]))
    } catch {
      /* ignore */
    }
  }, [resolution, kind, split, includedIds])

  const chart = useMemo(
    () => buildHistoryChart(included, resolution, rangeFrom, rangeTo),
    [included, resolution, rangeFrom, rangeTo],
  )
  const table = useMemo(
    () => buildHistoryTable(included, rangeFrom, rangeTo),
    [included, rangeFrom, rangeTo],
  )
  const snap = useMemo(
    () => historySnapshot(included, rangeFrom, rangeTo),
    [included, rangeFrom, rangeTo],
  )

  const tableRows = useMemo(() => {
    const rows = [...table.rows]
    rows.sort((a, b) => {
      if (sort === 'yoy') {
        const av = a.yoy
        const bv = b.yoy
        const aOk = av != null
        const bOk = bv != null
        if (aOk && bOk && av !== bv) return bv! - av!
        if (aOk !== bOk) return aOk ? -1 : 1
      }
      const av = a.latest
      const bv = b.latest
      const aOk = av != null
      const bOk = bv != null
      if (aOk && bOk && av !== bv) return bv! - av!
      if (aOk !== bOk) return aOk ? -1 : 1
      return a.name.localeCompare(b.name)
    })
    return rows
  }, [table.rows, sort])

  function applyPeriod(fromRaw: string, toRaw: string) {
    const a = Number(fromRaw)
    const b = Number(toRaw)
    if (!Number.isFinite(a) || !Number.isFinite(b)) return
    if (a < 1000 || a > 9999 || b < 1000 || b > 9999) return
    const lo = Math.min(a, b)
    const hi = Math.max(a, b)
    if (lo === rangeFrom && hi === rangeTo) return
    setFromYear(lo)
    setToYear(hi)
  }

  function toggleSeries(id: string) {
    const next = new Set(includedIds)
    if (next.has(id)) next.delete(id)
    else next.add(id)
    setIncludedOverride([...next])
  }

  const completeness = useMemo(() => {
    const asOf = new Date()
    const map = new Map<string, HistoryCompleteness>()
    for (const s of allSeries) {
      map.set(s.id, seriesCompleteness(s, asOf, rangeFrom, rangeTo))
    }
    return map
  }, [allSeries, rangeFrom, rangeTo])

  const attentionCount = included.filter((s) => {
    const c = completeness.get(s.id)
    return c && (c.stale || c.gapCount > 0)
  }).length

  const portfoliosGroup = allSeries.filter((s) => s.kind === 'portfolio')
  const savingsGroup = allSeries.filter((s) => s.kind === 'savings')
  const needsFx = allSeries.some((s) => !s.inChf)
  const yoyPositive = snap.yoy != null && snap.yoy >= 0

  useGuideTeleport('history')

  if (allSeries.length === 0) {
    return (
      <div className="px-1 py-10 text-center text-sm text-white/40" data-guide-anchor="history">
        <div className="mb-3 flex justify-center">
          <FeatureGuideButton id="history" />
        </div>
        Add monthly totals on Portfolio → Actuals, or year-end balances on Savings → Actuals.
      </div>
    )
  }

  return (
    <div className="space-y-5" data-guide-anchor="history">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div className="flex flex-wrap items-center gap-3">
<FeatureGuideButton id="history" />
          <Seg
            label="Resolution"
            value={resolution}
            options={[
              { id: 'monthly', label: 'Monthly' },
              { id: 'yearly', label: 'Yearly' },
            ]}
            onChange={setResolution}
          />
          <Seg
            label="Chart"
            value={kind}
            options={[
              { id: 'line', label: 'Line' },
              { id: 'stacked', label: 'Stacked' },
            ]}
            onChange={setKind}
          />
          <Seg
            label="Series"
            value={split}
            options={[
              { id: 'total', label: 'Total' },
              { id: 'assets', label: 'By asset' },
            ]}
            onChange={setSplit}
          />
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <label className="flex items-center gap-1.5 text-xs text-white/50">
            From
            <input
              className="input !w-[5.5rem] !py-1 !text-xs tabular-nums"
              type="number"
              value={fromDraft}
              onChange={(e) => {
                const v = e.target.value
                setFromDraft(v)
                applyPeriod(v, toDraft)
              }}
              onBlur={() => applyPeriod(fromDraft, toDraft)}
              onKeyDown={(e) => {
                if (e.key === 'Enter') applyPeriod(fromDraft, toDraft)
              }}
            />
          </label>
          <label className="flex items-center gap-1.5 text-xs text-white/50">
            To
            <input
              className="input !w-[5.5rem] !py-1 !text-xs tabular-nums"
              type="number"
              value={toDraft}
              onChange={(e) => {
                const v = e.target.value
                setToDraft(v)
                applyPeriod(fromDraft, toDraft)
              }}
              onBlur={() => applyPeriod(fromDraft, toDraft)}
              onKeyDown={(e) => {
                if (e.key === 'Enter') applyPeriod(fromDraft, toDraft)
              }}
            />
          </label>
        </div>
      </div>

      {needsFx ? (
        <p className="text-[11px] text-amber-300/90">
          Investing actuals are in USD
          {fxError ? ` — ${fxError}` : ' and need a CHF rate to join the total'}.
          <button type="button" className="btn-ghost ml-2 !py-0.5 !text-[11px]" onClick={() => void loadFx()}>
            Retry FX
          </button>
        </p>
      ) : null}

      <div className="panel space-y-3">
        <FullscreenChart title="Recorded actuals">
          <HistoryChart
            rows={chart.rows}
            series={included}
            kind={kind}
            split={split}
            annotations={annotations}
            goals={showGoals ? goals : []}
          />
        </FullscreenChart>
        <ChartNotes
          annotations={annotations}
          error={notesError}
          defaultYear={rangeTo}
          onAdd={addAnnotation}
          onUpdate={updateAnnotation}
          onRemove={removeAnnotation}
        />
        <ChartGoals
          goals={goals}
          error={goalsError}
          defaultYear={rangeTo}
          show={showGoals}
          onShowChange={setShowGoals}
          onAdd={addGoal}
          onUpdate={updateGoal}
          onRemove={removeGoal}
        />
        <p className="text-sm text-white/70">
          Latest{' '}
          <span className="tabular-nums text-white">
            {formatMoney(snap.total, 'CHF')}
          </span>
          {snap.asOfLabel ? (
            <span className="text-white/40"> · {snap.asOfLabel}</span>
          ) : null}
          {snap.yoy != null ? (
            <span className={`ml-2 tabular-nums ${yoyPositive ? 'text-emerald-300/90' : 'text-red-300/90'}`}>
              {yoyPositive ? '+' : ''}
              {formatPercent(snap.yoy)}
              {snap.prevYear != null ? ` vs ${snap.prevYear} year-end` : ''}
            </span>
          ) : null}
        </p>
      </div>

      <div>
        <div className="section-header mb-2">
          <h3 className="section-title">Include</h3>
        </div>
        {portfoliosGroup.length > 0 ? (
          <Group
            label="Portfolios"
            series={portfoliosGroup}
            included={includedIds}
            completeness={completeness}
            focusSeriesId={focusSeriesId}
            rangeFrom={rangeFrom}
            rangeTo={rangeTo}
            onRepairActuals={onRepairActuals}
            onToggle={toggleSeries}
          />
        ) : null}
        {savingsGroup.length > 0 ? (
          <Group
            label="Savings"
            series={savingsGroup}
            included={includedIds}
            completeness={completeness}
            focusSeriesId={focusSeriesId}
            rangeFrom={rangeFrom}
            rangeTo={rangeTo}
            onRepairActuals={onRepairActuals}
            onToggle={toggleSeries}
          />
        ) : null}
        {attentionCount > 0 ? (
          <p className="mt-1.5 text-[11px] text-amber-300/80">
            {attentionCount} included series{' '}
            {attentionCount === 1 ? 'needs' : 'need'} attention (stale or gaps).
          </p>
        ) : null}
      </div>

      <div>
        <div className="section-header mb-2">
          <h3 className="section-title">Year-end</h3>
          <div
            className="inline-flex gap-1 border-b border-white/10"
            role="group"
            aria-label="Sort table"
          >
            <button
              type="button"
              className={`-mb-px border-b-2 px-2 py-1 text-[11px] font-medium ${
                sort === 'latest' ? 'border-emerald-400 text-white' : 'border-transparent text-white/50'
              }`}
              onClick={() => setSort('latest')}
            >
              Latest
            </button>
            <button
              type="button"
              className={`-mb-px border-b-2 px-2 py-1 text-[11px] font-medium ${
                sort === 'yoy' ? 'border-emerald-400 text-white' : 'border-transparent text-white/50'
              }`}
              onClick={() => setSort('yoy')}
            >
              YoY
            </button>
          </div>
        </div>
        <div className="table-shell overflow-x-auto">
          <table className="min-w-[480px] text-sm">
            <thead className="text-[11px] uppercase tracking-wider text-white/45">
              <tr>
                <th className="sticky left-0 z-10 bg-[#121820] px-3 py-2 text-left font-medium">
                  Series
                </th>
                {table.years.map((y) => (
                  <th key={y} className="px-3 py-2 text-right font-medium tabular-nums">
                    {y}
                  </th>
                ))}
                <th className="px-3 py-2 text-right font-medium">YoY</th>
              </tr>
            </thead>
            <tbody>
              {tableRows.map((r) => (
                <tr key={r.id} className="border-t border-white/5 text-white/85">
                  <td className="sticky left-0 z-10 bg-[#121820] px-3 py-2">
                    <span
                      className="mr-1.5 inline-block h-2 w-2 rounded-sm"
                      style={{ background: r.color }}
                    />
                    {r.name}
                    {!r.inChf ? (
                      <span className="ml-1 text-[10px] text-amber-300/80">USD</span>
                    ) : null}
                  </td>
                  {table.years.map((y) => (
                    <td key={y} className="px-3 py-2 text-right tabular-nums">
                      {formatMoney(r.byYear[y], r.inChf ? 'CHF' : 'USD')}
                    </td>
                  ))}
                  <td
                    className={`px-3 py-2 text-right tabular-nums ${
                      r.yoy != null && r.yoy >= 0 ? 'text-emerald-300/90' : 'text-red-300/80'
                    }`}
                  >
                    {formatPercent(r.yoy)}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  )
}

function Seg<T extends string>({
  label,
  value,
  options,
  onChange,
}: {
  label: string
  value: T
  options: { id: T; label: string }[]
  onChange: (v: T) => void
}) {
  return (
    <div
      className="inline-flex gap-1 border-b border-white/10"
      role="group"
      aria-label={label}
    >
      {options.map((o) => (
        <button
          key={o.id}
          type="button"
          className={`-mb-px border-b-2 px-2.5 py-1 text-xs font-medium transition ${
            value === o.id
              ? 'border-emerald-400 text-white'
              : 'border-transparent text-white/50 hover:text-white/80'
          }`}
          onClick={() => onChange(o.id)}
        >
          {o.label}
        </button>
      ))}
    </div>
  )
}

function Group({
  label,
  series,
  included,
  completeness,
  focusSeriesId,
  rangeFrom,
  rangeTo,
  onRepairActuals,
  onToggle,
}: {
  label: string
  series: HistorySeries[]
  included: Set<string>
  completeness: Map<string, HistoryCompleteness>
  focusSeriesId: string | null
  rangeFrom: number
  rangeTo: number
  onRepairActuals?: (repair: ActualsRepairTarget) => void
  onToggle: (id: string) => void
}) {
  const asOf = new Date()
  return (
    <div className="mb-2">
      <div className="mb-1 text-[10px] font-medium uppercase tracking-wide text-white/35">
        {label}
      </div>
      <div className="flex flex-wrap gap-x-3 gap-y-1">
        {series.map((s) => {
          const hint = formatCompletenessHint(completeness.get(s.id))
          const pulsing = focusSeriesId === s.id
          const periodKey =
            hint != null
              ? historyAttentionPeriodKey(s, asOf, rangeFrom, rangeTo)
              : null
          const repair =
            periodKey != null ? repairTargetForHistorySeries(s, periodKey) : null
          const hintRepair =
            hint && repair && onRepairActuals
              ? { repair, onClick: onRepairActuals, periodKey }
              : null
          return (
          <label
            key={s.id}
            data-history-series={s.id}
            className={`flex cursor-pointer items-center gap-1.5 rounded px-1 py-0.5 text-xs text-white/80 transition ${
              pulsing ? 'ring-1 ring-amber-400/70 bg-amber-500/10' : ''
            }`}
            title={hint && !hintRepair ? hint : undefined}
          >
            <input
              type="checkbox"
              className="h-3.5 w-3.5 accent-emerald-500"
              checked={included.has(s.id)}
              onChange={() => onToggle(s.id)}
            />
            <span className="h-2 w-2 rounded-sm" style={{ background: s.color }} />
            {s.name}
            {!s.inChf ? <span className="text-[10px] text-amber-300/80">USD</span> : null}
            {hint ? (
              hintRepair ? (
                <button
                  type="button"
                  className="text-[10px] text-amber-300/75 transition hover:text-amber-200/90"
                  title={`Open Actuals · ${hintRepair.periodKey}`}
                  onClick={(e) => {
                    e.preventDefault()
                    e.stopPropagation()
                    hintRepair.onClick(hintRepair.repair)
                  }}
                >
                  {hint}
                </button>
              ) : (
                <span className="text-[10px] text-amber-300/75">{hint}</span>
              )
            ) : null}
          </label>
          )
        })}
      </div>
    </div>
  )
}
