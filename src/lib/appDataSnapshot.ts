/**
 * Unified app data snapshot for Export / Import and linked data file.
 * Source of truth domains stay in their own loaders; this package is the portable envelope.
 */
import type {
  IncomeCostState,
  OverviewState,
  ChartAnnotation,
  NetWorthGoal,
  SavedComparable,
  SavedPortfolio,
  SavedScenario,
  SavingsState,
  PortfolioActualsState,
  PortfolioContributionsState,
  PortfolioSharedCashState,
  PortfolioSharedPositionsState,
  PortfolioTradesState,
  PortfolioExternalCashState,
} from '../types'
import { emptyIncomeCostState } from './incomeCost'
import { defaultOverviewState } from './overview'
import { emptyPortfolioContributions } from './portfolioContributions'
import {
  emptyPortfolioActuals,
  hasActualMonths,
  normalizePortfolioActuals,
  pickActualsFromPortfolios,
} from './portfolioActuals'
import { emptySavingsState } from './savings'
import { loadScenarios, saveScenarios } from './storage'
import { loadPortfolios, loadSelectedPortfolioId, savePortfolios } from './portfolioStorage'
import { loadIncomeCost, saveIncomeCost } from './incomeCostStorage'
import { loadSavings, saveSavings } from './savingsStorage'
import { loadOverview, saveOverview } from './overviewStorage'
import { loadComparables, saveComparables } from './comparablesStorage'
import { loadAnnotations, saveAnnotations } from './annotationsStorage'
import { normalizeChartAnnotation } from './annotations'
import { loadGoals, saveGoals } from './goalsStorage'
import { normalizeNetWorthGoal } from './goals'
import { withLinkedMirrorSuppressed } from './linkedMirrorGate'
import {
  loadPortfolioContributions,
  normalizePortfolioContributions,
  savePortfolioContributions,
} from './portfolioContributionsStorage'
import {
  loadPortfolioActuals,
  savePortfolioActuals,
} from './portfolioActualsStorage'
import {
  applyLinkedSaveMode,
  getLinkedSaveMode,
  parseLinkedSaveMode,
  type LinkedSaveMode,
} from './linkedSaveMode'
import {
  applyPortfolioActualsModeSetting,
  getPortfolioActualsMode,
  parsePortfolioActualsMode,
  type PortfolioActualsMode,
} from './portfolioActualsMode'
import {
  applyPortfolioCashModeSetting,
  getPortfolioCashMode,
  parsePortfolioCashMode,
  type PortfolioCashMode,
} from './portfolioCashMode'
import {
  applyPortfolioPositionsModeSetting,
  getPortfolioPositionsMode,
  parsePortfolioPositionsMode,
  type PortfolioPositionsMode,
} from './portfolioPositionsMode'
import { emptyPortfolioSharedCash, normalizePortfolioSharedCash } from './portfolioSharedCash'
import {
  loadPortfolioSharedCash,
  savePortfolioSharedCash,
} from './portfolioSharedCashStorage'
import {
  emptyPortfolioSharedPositions,
  normalizePortfolioSharedPositions,
} from './portfolioSharedPositions'
import {
  loadPortfolioSharedPositions,
  savePortfolioSharedPositions,
} from './portfolioSharedPositionsStorage'
import {
  backfillPortfolioTradeHoldingLinks,
  emptyPortfolioTrades,
  normalizePortfolioTrades,
} from './portfolioTrades'
import {
  loadPortfolioTrades,
  savePortfolioTrades,
} from './portfolioTradesStorage'
import { normalizePortfolioExternalCash } from './portfolioExternalCash'
import {
  loadPortfolioExternalCash,
  savePortfolioExternalCash,
} from './portfolioExternalCashStorage'
import {
  mergeFxDailyCacheFromSnapshot,
  parseFxDailyRatesMap,
  readFxDailyCache,
} from './historicalFxStorage'

export const APP_DATA_FILE_NAME = 'financial-model.json'
export const APP_DATA_SNAPSHOT_VERSION = 1 as const

export type AppDataSnapshot = {
  version: typeof APP_DATA_SNAPSHOT_VERSION
  exportedAt: string
  scenarios: SavedScenario[]
  portfolios: SavedPortfolio[]
  selectedPortfolioId?: string | null
  incomeCost: IncomeCostState
  savings: SavingsState
  overview: OverviewState
  comparables: SavedComparable[]
  annotations: ChartAnnotation[]
  goals: NetWorthGoal[]
  portfolioContributions?: PortfolioContributionsState
  portfolioActuals?: PortfolioActualsState
  portfolioSharedCash?: PortfolioSharedCashState
  /** Per book vs one shared cash plan. Optional on older saves (defaults per book). */
  portfolioCashMode?: PortfolioCashMode
  portfolioSharedPositions?: PortfolioSharedPositionsState
  /** Per book vs one shared holdings list. Optional on older saves (defaults per book). */
  portfolioPositionsMode?: PortfolioPositionsMode
  /** Shared (default) vs per-book value actuals + money-in. */
  portfolioActualsMode?: PortfolioActualsMode
  /** How the linked file auto-saves. File-level; optional on older saves. */
  linkedSaveMode?: LinkedSaveMode
  /** Executed trade ledger (all books). Optional on older saves. */
  portfolioTrades?: PortfolioTradesState
  /** Wire transfers for TWR (per book). Optional on older saves. */
  portfolioExternalCash?: PortfolioExternalCashState
  /** Trade-era USD/CHF ECB daily rates (YYYY-MM-DD → rate). Optional on older saves. */
  historicalFxUsdChfDaily?: Record<string, number>
}

export function collectAppData(): AppDataSnapshot {
  return {
    version: APP_DATA_SNAPSHOT_VERSION,
    exportedAt: new Date().toISOString(),
    scenarios: loadScenarios(),
    portfolios: loadPortfolios(),
    selectedPortfolioId: loadSelectedPortfolioId(),
    incomeCost: loadIncomeCost(),
    savings: loadSavings(),
    overview: loadOverview(),
    comparables: loadComparables(),
    annotations: loadAnnotations(),
    goals: loadGoals(),
    portfolioContributions: loadPortfolioContributions(),
    portfolioActuals: loadPortfolioActuals(),
    portfolioSharedCash: loadPortfolioSharedCash(),
    portfolioCashMode: getPortfolioCashMode(),
    portfolioSharedPositions: loadPortfolioSharedPositions(),
    portfolioPositionsMode: getPortfolioPositionsMode(),
    portfolioActualsMode: getPortfolioActualsMode(),
    linkedSaveMode: getLinkedSaveMode(),
    portfolioTrades: loadPortfolioTrades(),
    portfolioExternalCash: loadPortfolioExternalCash(),
    ...(() => {
      const historicalFxUsdChfDaily = readFxDailyCache()
      return Object.keys(historicalFxUsdChfDaily).length > 0
        ? { historicalFxUsdChfDaily }
        : {}
    })(),
  }
}

/** Blank model — same shape as a first-time user. */
export function emptyAppData(): AppDataSnapshot {
  return {
    version: APP_DATA_SNAPSHOT_VERSION,
    exportedAt: new Date().toISOString(),
    scenarios: [],
    portfolios: [],
    selectedPortfolioId: null,
    incomeCost: emptyIncomeCostState(),
    savings: emptySavingsState(),
    overview: defaultOverviewState(),
    comparables: [],
    annotations: [],
    goals: [],
    portfolioContributions: emptyPortfolioContributions(),
    portfolioActuals: emptyPortfolioActuals(),
    portfolioSharedCash: emptyPortfolioSharedCash(),
    portfolioCashMode: 'perPortfolio',
    portfolioSharedPositions: emptyPortfolioSharedPositions(),
    portfolioPositionsMode: 'perPortfolio',
    portfolioActualsMode: 'shared',
    linkedSaveMode: getLinkedSaveMode(),
    portfolioTrades: emptyPortfolioTrades(),
  }
}

function isRecord(v: unknown): v is Record<string, unknown> {
  return typeof v === 'object' && v !== null
}

/** Parse and lightly validate a snapshot from JSON. */
export function parseAppDataSnapshot(raw: unknown): AppDataSnapshot | { error: string } {
  if (!isRecord(raw)) return { error: 'Invalid file: not a JSON object' }
  if (raw.version !== 1 && raw.version !== APP_DATA_SNAPSHOT_VERSION) {
    // Accept missing version only if domains look present
    if (raw.version != null && raw.version !== 1) {
      return { error: `Unsupported snapshot version: ${String(raw.version)}` }
    }
  }
  if (!Array.isArray(raw.scenarios)) return { error: 'Invalid file: missing scenarios' }
  if (!Array.isArray(raw.portfolios)) return { error: 'Invalid file: missing portfolios' }
  if (!isRecord(raw.incomeCost)) return { error: 'Invalid file: missing incomeCost' }
  if (!isRecord(raw.savings)) return { error: 'Invalid file: missing savings' }
  if (!isRecord(raw.overview)) return { error: 'Invalid file: missing overview' }

  return {
    version: APP_DATA_SNAPSHOT_VERSION,
    exportedAt:
      typeof raw.exportedAt === 'string' ? raw.exportedAt : new Date().toISOString(),
    scenarios: raw.scenarios as SavedScenario[],
    portfolios: raw.portfolios as SavedPortfolio[],
    selectedPortfolioId:
      typeof raw.selectedPortfolioId === 'string' && raw.selectedPortfolioId
        ? raw.selectedPortfolioId
        : raw.selectedPortfolioId === null
          ? null
          : undefined,
    incomeCost: raw.incomeCost as IncomeCostState,
    savings: raw.savings as SavingsState,
    overview: raw.overview as OverviewState,
    comparables: Array.isArray(raw.comparables)
      ? (raw.comparables as SavedComparable[])
      : [],
    annotations: Array.isArray(raw.annotations)
      ? raw.annotations
          .map(normalizeChartAnnotation)
          .filter((a): a is ChartAnnotation => a != null)
      : [],
    goals: Array.isArray(raw.goals)
      ? raw.goals
          .map(normalizeNetWorthGoal)
          .filter((g): g is NetWorthGoal => g != null)
      : [],
    portfolioContributions: normalizePortfolioContributions(raw.portfolioContributions),
    portfolioActuals: (() => {
      const mode = parsePortfolioActualsMode(raw.portfolioActualsMode) ?? 'shared'
      const stored = normalizePortfolioActuals(raw.portfolioActuals)
      if (mode === 'perPortfolio') return stored
      if (hasActualMonths(stored)) return stored
      return pickActualsFromPortfolios(
        raw.portfolios as SavedPortfolio[],
        typeof raw.selectedPortfolioId === 'string' ? raw.selectedPortfolioId : null,
      )
    })(),
    portfolioSharedCash: normalizePortfolioSharedCash(raw.portfolioSharedCash),
    portfolioCashMode: parsePortfolioCashMode(raw.portfolioCashMode),
    portfolioSharedPositions: normalizePortfolioSharedPositions(raw.portfolioSharedPositions),
    portfolioPositionsMode: parsePortfolioPositionsMode(raw.portfolioPositionsMode),
    portfolioActualsMode: parsePortfolioActualsMode(raw.portfolioActualsMode),
    linkedSaveMode: parseLinkedSaveMode(raw.linkedSaveMode),
    portfolioTrades: normalizePortfolioTrades(raw.portfolioTrades),
    portfolioExternalCash: normalizePortfolioExternalCash(raw.portfolioExternalCash),
    historicalFxUsdChfDaily: parseFxDailyRatesMap(raw.historicalFxUsdChfDaily),
  }
}

/**
 * Write snapshot into browser localStorage via existing domain savers.
 * Does not update React state — caller should remountApp() (or reload) after import.
 * Suppresses linked-file mirror so hydrate/import does not immediately re-prompt for write.
 */
export function applyAppDataToLocalStorage(
  snapshot: AppDataSnapshot,
): { ok: true } | { ok: false; error: string } {
  return withLinkedMirrorSuppressed(() => {
    const actualsMode = snapshot.portfolioActualsMode ?? 'shared'
    applyPortfolioActualsModeSetting(actualsMode)
    if (snapshot.portfolioCashMode) {
      applyPortfolioCashModeSetting(snapshot.portfolioCashMode)
    } else {
      applyPortfolioCashModeSetting('perPortfolio')
    }
    if (snapshot.portfolioPositionsMode) {
      applyPortfolioPositionsModeSetting(snapshot.portfolioPositionsMode)
    } else {
      applyPortfolioPositionsModeSetting('perPortfolio')
    }

    const r1 = saveScenarios(snapshot.scenarios)
    if (!r1.ok) return { ok: false, error: r1.error }

    const r2 = savePortfolios(snapshot.portfolios, snapshot.selectedPortfolioId)
    if (!r2.ok) return { ok: false, error: r2.error }

    const r3 = saveIncomeCost(snapshot.incomeCost)
    if (!r3.ok) return { ok: false, error: r3.error }

    const r4 = saveSavings(snapshot.savings)
    if (!r4.ok) return { ok: false, error: r4.error }

    const r5 = saveOverview(snapshot.overview)
    if (!r5.ok) return { ok: false, error: r5.error }

    const r6 = saveComparables(snapshot.comparables ?? [])
    if (!r6.ok) return { ok: false, error: r6.error }

    const r7 = saveAnnotations(snapshot.annotations ?? [])
    if (!r7.ok) return { ok: false, error: r7.error }

    const r8 = saveGoals(snapshot.goals ?? [])
    if (!r8.ok) return { ok: false, error: r8.error }

    const r9 = savePortfolioContributions(
      actualsMode === 'perPortfolio'
        ? emptyPortfolioContributions()
        : normalizePortfolioContributions(snapshot.portfolioContributions),
    )
    if (!r9.ok) return { ok: false, error: r9.error }

    const actuals =
      actualsMode === 'perPortfolio'
        ? emptyPortfolioActuals()
        : hasActualMonths(snapshot.portfolioActuals)
          ? normalizePortfolioActuals(snapshot.portfolioActuals)
          : pickActualsFromPortfolios(snapshot.portfolios, snapshot.selectedPortfolioId)
    const r10 = savePortfolioActuals(actuals)
    if (!r10.ok) return { ok: false, error: r10.error }

    const r11 = savePortfolioSharedCash(
      normalizePortfolioSharedCash(snapshot.portfolioSharedCash),
    )
    if (!r11.ok) return { ok: false, error: r11.error }

    const r11b = savePortfolioSharedPositions(
      normalizePortfolioSharedPositions(snapshot.portfolioSharedPositions),
    )
    if (!r11b.ok) return { ok: false, error: r11b.error }

    if (snapshot.linkedSaveMode) applyLinkedSaveMode(snapshot.linkedSaveMode)

    const r12 = savePortfolioTrades(
      backfillPortfolioTradeHoldingLinks(
        normalizePortfolioTrades(snapshot.portfolioTrades),
        snapshot.portfolios,
        snapshot.scenarios,
      ),
    )
    if (!r12.ok) return { ok: false, error: r12.error }

    const r13 = savePortfolioExternalCash(
      normalizePortfolioExternalCash(snapshot.portfolioExternalCash),
    )
    if (!r13.ok) return { ok: false, error: r13.error }

    if (snapshot.historicalFxUsdChfDaily) {
      mergeFxDailyCacheFromSnapshot(snapshot.historicalFxUsdChfDaily)
    }

    return { ok: true }
  })
}

export function downloadAppDataExport(snapshot?: AppDataSnapshot): void {
  const data = snapshot ?? collectAppData()
  const name = `financial-model-export-${data.exportedAt.slice(0, 10)}.json`
  const blob = new Blob([JSON.stringify(data, null, 2)], {
    type: 'application/json',
  })
  const url = URL.createObjectURL(blob)
  const a = document.createElement('a')
  a.href = url
  a.download = name
  a.rel = 'noopener'
  // iOS Safari often needs the node in the DOM and a user gesture (caller provides gesture)
  document.body.appendChild(a)
  a.click()
  a.remove()
  // Delay revoke so iOS can start the download/share pipeline
  window.setTimeout(() => URL.revokeObjectURL(url), 2_000)
}

/**
 * Prefer the system Share sheet on mobile (Save to Files / AirDrop).
 * Falls back to a normal download when Share is unavailable.
 */
export async function exportAppData(snapshot?: AppDataSnapshot): Promise<
  { ok: true; method: 'share' | 'download' } | { ok: false; error: string }
> {
  try {
    const data = snapshot ?? collectAppData()
    const name = `financial-model-export-${data.exportedAt.slice(0, 10)}.json`
    const blob = new Blob([JSON.stringify(data, null, 2)], {
      type: 'application/json',
    })
    const file = new File([blob], name, { type: 'application/json' })

    const nav = navigator as Navigator & {
      canShare?: (data: { files?: File[] }) => boolean
      share?: (data: { files?: File[]; title?: string; text?: string }) => Promise<void>
    }

    if (typeof nav.share === 'function' && typeof nav.canShare === 'function') {
      try {
        if (nav.canShare({ files: [file] })) {
          await nav.share({
            files: [file],
            title: 'Financial model backup',
            text: name,
          })
          return { ok: true, method: 'share' }
        }
      } catch (e) {
        // User cancelled share — not an error for the app
        if (e instanceof DOMException && e.name === 'AbortError') {
          return { ok: true, method: 'share' }
        }
        // Fall through to download
      }
    }

    downloadAppDataExport(data)
    return { ok: true, method: 'download' }
  } catch (e) {
    return {
      ok: false,
      error: e instanceof Error ? e.message : 'Export failed',
    }
  }
}

export async function readSnapshotFromFile(
  file: File,
): Promise<AppDataSnapshot | { error: string }> {
  try {
    const text = await file.text()
    const json: unknown = JSON.parse(text)
    return parseAppDataSnapshot(json)
  } catch (e) {
    return {
      error: e instanceof Error ? e.message : 'Failed to read file',
    }
  }
}
