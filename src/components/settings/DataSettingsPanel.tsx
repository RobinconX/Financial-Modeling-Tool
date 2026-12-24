import { useCallback, useEffect, useRef, useState } from 'react'
import {
  addAccount,
  applyLoadedSave,
  catalogImportSuccessMessage,
  createEmptyAccount,
  deleteAccount,
  downloadAllAccountsExport,
  duplicateAccount,
  DEFAULT_ACCOUNT_NAME,
  ensureCatalog,
  isSnapshotPopulated,
  loadCatalog,
  readSaveFileFromFile,
  renameAccount,
  replaceSelectedSnapshot,
  suggestedImportName,
  switchAccount,
  type AccountCatalog,
  type ParsedSaveFile,
} from '../../lib/accountCatalog'
import { collectAppData, downloadAppDataExport } from '../../lib/appDataSnapshot'
import { fillAccountWithExample } from '../../lib/exampleSeed'
import { downloadTableExport } from '../../lib/tableExport'
import { remountApp } from '../../lib/appRemount'
import {
  createDataFile,
  getFileLinkingSupport,
  getLinkedFileStatus,
  isFileSystemAccessSupported,
  getLastLinkedFileSaveEvent,
  linkDataFile,
  preloadLinkedFileHandle,
  relinkLinkedDataFile,
  requestLinkedFileAccess,
  startLinkedFilePermissionRequest,
  unlinkDataFile,
  type LinkedFileGesturePermission,
  writeLinkedSnapshot,
  getLinkedSaveMode,
  setLinkedSaveMode,
  type LinkedFileStatus,
  type LinkedSaveMode,
} from '../../lib/linkedDataFile'
import { ConfirmDialog } from '../common/ConfirmDialog'
import { FeatureGuideButton } from '../guides/FeatureGuideButton'
import { SettingsPortfolioSection } from './SettingsPortfolioSection'
import { useGuideTeleport } from '../guides/useGuideTeleport'
import type { PortfolioCashMode } from '../../lib/portfolioCashMode'
import {
  buildSwitchToPerPortfolio,
  buildSwitchToShared,
  type SwitchToPerPortfolioChoice,
} from '../../lib/portfolioCashModeSwitch'
import type { PortfolioPositionsMode } from '../../lib/portfolioPositionsMode'
import {
  buildSwitchPositionsToPerPortfolio,
  buildSwitchPositionsToShared,
  type SwitchPositionsToPerPortfolioChoice,
} from '../../lib/portfolioPositionsModeSwitch'
import type { PortfolioActualsMode } from '../../lib/portfolioActualsMode'
import {
  buildSwitchActualsToPerPortfolio,
  buildSwitchActualsToShared,
  emptySharedActualsStores,
  type SwitchActualsToPerPortfolioChoice,
} from '../../lib/portfolioActualsModeSwitch'
import { portfolioSeedDisplayCurrency } from '../../lib/portfolioDisplayCurrency'
import { loadSelectedPortfolioId } from '../../lib/portfolioStorage'
import type {
  DisplayCurrency,
  PortfolioActualsState,
  PortfolioContributionsState,
  PortfolioSharedCashState,
  PortfolioSharedPositionsState,
  SavedPortfolio,
} from '../../types'

type Props = {
  onClose?: () => void
  portfolios: SavedPortfolio[]
  replacePortfolios: (next: SavedPortfolio[]) => boolean
  portfolioCashMode: PortfolioCashMode
  onPortfolioCashModeChange: (mode: PortfolioCashMode) => void
  sharedCash: PortfolioSharedCashState
  replaceSharedCash: (next: PortfolioSharedCashState) => boolean
  portfolioPositionsMode: PortfolioPositionsMode
  onPortfolioPositionsModeChange: (mode: PortfolioPositionsMode) => void
  sharedPositions: PortfolioSharedPositionsState
  replaceSharedPositions: (next: PortfolioSharedPositionsState) => boolean
  portfolioActualsMode: PortfolioActualsMode
  onPortfolioActualsModeChange: (mode: PortfolioActualsMode) => void
  portfolioActuals: PortfolioActualsState
  replacePortfolioActuals: (next: PortfolioActualsState) => boolean
  portfolioContributions: PortfolioContributionsState
  replacePortfolioContributions: (next: PortfolioContributionsState) => boolean
}

export function DataSettingsPanel({
  onClose,
  portfolios,
  replacePortfolios,
  portfolioCashMode,
  onPortfolioCashModeChange,
  sharedCash,
  replaceSharedCash,
  portfolioPositionsMode,
  onPortfolioPositionsModeChange,
  sharedPositions,
  replaceSharedPositions,
  portfolioActualsMode,
  onPortfolioActualsModeChange,
  portfolioActuals,
  replacePortfolioActuals,
  portfolioContributions,
  replacePortfolioContributions,
}: Props) {
  const [status, setStatus] = useState<LinkedFileStatus | null>(null)
  const [busy, setBusy] = useState(false)
  const [message, setMessage] = useState<string | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [allowRelinkHint, setAllowRelinkHint] = useState(false)
  const [pendingImport, setPendingImport] = useState<
    | { kind: 'snapshot'; parsed: Extract<ParsedSaveFile, { kind: 'snapshot' }>; name: string }
    | { kind: 'catalog'; parsed: Extract<ParsedSaveFile, { kind: 'catalog' }> }
    | null
  >(null)
  const fileInputRef = useRef<HTMLInputElement>(null)
  const [saveMode, setSaveMode] = useState<LinkedSaveMode>(getLinkedSaveMode)
  const [pendingCashMode, setPendingCashMode] = useState<PortfolioCashMode | null>(null)
  const [sharedSeedPortfolioId, setSharedSeedPortfolioId] = useState<string | null>(null)
  const [sharedSeedCurrency, setSharedSeedCurrency] = useState<DisplayCurrency>('USD')
  const [cashModeError, setCashModeError] = useState<string | null>(null)
  const [pendingPositionsMode, setPendingPositionsMode] =
    useState<PortfolioPositionsMode | null>(null)
  const [positionsSeedPortfolioId, setPositionsSeedPortfolioId] = useState<string | null>(null)
  const [positionsModeError, setPositionsModeError] = useState<string | null>(null)
  const [pendingActualsMode, setPendingActualsMode] =
    useState<PortfolioActualsMode | null>(null)
  const [actualsSeedPortfolioId, setActualsSeedPortfolioId] = useState<string | null>(null)
  const [actualsSeedCurrency, setActualsSeedCurrency] = useState<DisplayCurrency>('USD')
  const [actualsModeError, setActualsModeError] = useState<string | null>(null)
  const catalog = loadCatalog()
  const accountCount = catalog?.accounts.length ?? 1
  const multi = accountCount > 1

  const refreshStatus = useCallback(async () => {
    const s = await getLinkedFileStatus()
    setStatus(s)
  }, [])

  useEffect(() => {
    preloadLinkedFileHandle()
    void refreshStatus()
  }, [refreshStatus])

  async function handleLink() {
    setBusy(true)
    setError(null)
    setMessage(null)
    const result = needsRelink ? await relinkLinkedDataFile() : await linkDataFile()
    setBusy(false)
    if (!result.ok) {
      if (result.error !== 'Cancelled') setError(result.error)
      return
    }
    await refreshStatus()
    if (result.action === 'loaded') {
      setMessage(`Loaded data from ${result.fileName}.`)
      remountApp()
      return
    }
    setMessage(
      `Linked empty file: ${result.fileName}. Current browser data was written to it.`,
    )
  }

  async function handleCreate() {
    setBusy(true)
    setError(null)
    setMessage(null)
    const result = await createDataFile()
    setBusy(false)
    if (!result.ok) {
      if (result.error !== 'Cancelled') setError(result.error)
      return
    }
    setMessage(`Created data file: ${result.fileName}`)
    await refreshStatus()
  }

  async function completeAllowFileAccess(gesture: LinkedFileGesturePermission) {
    if (!gesture.ok) {
      setError(gesture.error)
      setAllowRelinkHint(Boolean(gesture.suggestRelink))
      return
    }
    setBusy(true)
    setError(null)
    setAllowRelinkHint(false)
    setMessage(null)
    try {
      const result = await requestLinkedFileAccess({ reloadFromFile: true }, gesture)
      if (!result.ok) {
        setError(result.error)
        setAllowRelinkHint(Boolean(result.suggestRelink))
        await refreshStatus()
        return
      }
      await refreshStatus()
      if (result.reloaded) {
        setMessage(`Access granted — loaded ${result.fileName}.`)
        remountApp()
        return
      }
      setMessage(`Access granted for ${result.fileName}.`)
    } finally {
      setBusy(false)
    }
  }

  async function handleUnlink() {
    setBusy(true)
    await unlinkDataFile()
    setBusy(false)
    setMessage('Unlinked data file. Browser storage is still used.')
    await refreshStatus()
  }

  async function handleSaveNow() {
    setBusy(true)
    setError(null)
    const result = await writeLinkedSnapshot()
    setBusy(false)
    if (!result.ok) {
      setError(result.error)
      await refreshStatus()
      return
    }
    setMessage('Saved current data to the linked file.')
    await refreshStatus()
  }

  function handleExport() {
    setError(null)
    downloadAppDataExport()
    setMessage('Download started — this file is the current account (same format as before).')
  }

  function handleExportAll() {
    setError(null)
    downloadAllAccountsExport()
    setMessage('Download started — all accounts in one save file.')
  }

  function handleExportTables() {
    setError(null)
    downloadTableExport()
    setMessage('Download started — open the Excel file.')
  }

  function finishChange() {
    void writeLinkedSnapshot()
    remountApp()
  }

  async function handleImportFile(file: File) {
    setBusy(true)
    setError(null)
    setMessage(null)
    setPendingImport(null)
    const parsed = await readSaveFileFromFile(file)
    setBusy(false)
    if ('error' in parsed) {
      setError(parsed.error)
      return
    }
    if (parsed.kind === 'catalog') {
      setPendingImport({ kind: 'catalog', parsed })
      return
    }
    setPendingImport({
      kind: 'snapshot',
      parsed,
      name: suggestedImportName(file.name),
    })
  }

  function confirmReplaceAll(parsed: Extract<ParsedSaveFile, { kind: 'catalog' }>) {
    const applied = applyLoadedSave(parsed)
    if (!applied.ok) {
      setError(applied.error)
      return
    }
    setPendingImport(null)
    setMessage(
      catalogImportSuccessMessage(
        parsed.catalog.accounts.length,
        parsed.skippedAccounts,
      ),
    )
    finishChange()
  }

  function confirmAddSnapshot(name: string, snapshot: ParsedSaveFile & { kind: 'snapshot' }) {
    addAccount({ name, snapshot: snapshot.snapshot, select: true })
    setPendingImport(null)
    setMessage(`Added account “${name}”.`)
    finishChange()
  }

  function confirmReplaceSnapshot(snapshot: ParsedSaveFile & { kind: 'snapshot' }) {
    const applied = replaceSelectedSnapshot(snapshot.snapshot)
    if (!applied.ok) {
      setError(applied.error)
      return
    }
    setPendingImport(null)
    setMessage('Replaced the current account.')
    finishChange()
  }

  const fsa = isFileSystemAccessSupported()
  const linking = getFileLinkingSupport()
  const needsAccess =
    status?.linked === true && status.permission !== 'granted'
  const needsRelink =
    needsAccess || getLastLinkedFileSaveEvent().status === 'load-failed'
  // On mobile without continuous link, Export/Import is the primary backup path
  const exportPrimary = !fsa

  useGuideTeleport('settings')

  const openPortfolio = (() => {
    const id = loadSelectedPortfolioId()
    if (id) {
      const p = portfolios.find((x) => x.id === id)
      if (p) return p
    }
    return portfolios[0] ?? null
  })()

  const openPortfolioTabId = loadSelectedPortfolioId()

  function seedCurrencyForPortfolio(portfolioId: string | null): DisplayCurrency {
    const p = portfolios.find((x) => x.id === portfolioId)
    if (!p) return 'USD'
    return portfolioSeedDisplayCurrency(p, openPortfolioTabId)
  }

  function requestCashMode(next: PortfolioCashMode) {
    if (next === portfolioCashMode) return
    setCashModeError(null)
    if (next === 'shared') {
      const id = openPortfolio?.id ?? portfolios[0]?.id ?? null
      setSharedSeedPortfolioId(id)
      setSharedSeedCurrency(seedCurrencyForPortfolio(id))
    }
    setPendingCashMode(next)
  }

  function handleSharedSeedPortfolioChange(portfolioId: string) {
    setSharedSeedPortfolioId(portfolioId)
    setSharedSeedCurrency(seedCurrencyForPortfolio(portfolioId))
  }

  function confirmSwitchToShared() {
    const seed = portfolios.find((p) => p.id === sharedSeedPortfolioId)
    if (!seed) {
      setCashModeError('Choose a portfolio to seed shared cash.')
      setPendingCashMode(null)
      return
    }
    const built = buildSwitchToShared(portfolios, seed.id, sharedSeedCurrency)
    if ('error' in built) {
      setCashModeError(built.error)
      setPendingCashMode(null)
      return
    }
    if (!replacePortfolios(built.portfolios) || !replaceSharedCash(built.sharedCash)) {
      setCashModeError('Could not save portfolio cash.')
      setPendingCashMode(null)
      return
    }
    onPortfolioCashModeChange('shared')
    setPendingCashMode(null)
    setSharedSeedPortfolioId(null)
    setSharedSeedCurrency('USD')
    setMessage('Portfolio cash is now shared across all books.')
    remountApp()
  }

  function requestActualsMode(next: PortfolioActualsMode) {
    if (next === portfolioActualsMode) return
    setActualsModeError(null)
    if (next === 'shared') {
      const id = openPortfolio?.id ?? portfolios[0]?.id ?? null
      setActualsSeedPortfolioId(id)
      setActualsSeedCurrency(seedCurrencyForPortfolio(id))
    }
    setPendingActualsMode(next)
  }

  function handleActualsSeedPortfolioChange(portfolioId: string) {
    setActualsSeedPortfolioId(portfolioId)
    setActualsSeedCurrency(seedCurrencyForPortfolio(portfolioId))
  }

  function confirmSwitchActualsToShared() {
    const seed = portfolios.find((p) => p.id === actualsSeedPortfolioId)
    if (!seed) {
      setActualsModeError('Choose a portfolio to seed shared actuals.')
      setPendingActualsMode(null)
      return
    }
    const built = buildSwitchActualsToShared(
      portfolios,
      seed.id,
      actualsSeedCurrency,
    )
    if ('error' in built) {
      setActualsModeError(built.error)
      setPendingActualsMode(null)
      return
    }
    if (
      !replacePortfolios(built.portfolios) ||
      !replacePortfolioActuals(built.sharedActuals) ||
      !replacePortfolioContributions(built.sharedContributions)
    ) {
      setActualsModeError('Could not save portfolio actuals.')
      setPendingActualsMode(null)
      return
    }
    onPortfolioActualsModeChange('shared')
    setPendingActualsMode(null)
    setActualsSeedPortfolioId(null)
    setActualsSeedCurrency('USD')
    setMessage('Portfolio actuals are now shared across all books.')
    remountApp()
  }

  function confirmSwitchActualsToPerPortfolio(choice: SwitchActualsToPerPortfolioChoice) {
    const next = buildSwitchActualsToPerPortfolio(
      portfolios,
      portfolioActuals,
      portfolioContributions,
      choice,
    )
    const empty = emptySharedActualsStores()
    if (
      !replacePortfolios(next) ||
      !replacePortfolioActuals(empty.sharedActuals) ||
      !replacePortfolioContributions(empty.sharedContributions)
    ) {
      setActualsModeError('Could not save portfolios.')
      setPendingActualsMode(null)
      return
    }
    onPortfolioActualsModeChange('perPortfolio')
    setPendingActualsMode(null)
    setMessage(
      choice === 'restore'
        ? 'Restored each portfolio’s stashed actuals.'
        : 'Applied shared actuals to every portfolio.',
    )
    remountApp()
  }

  function confirmSwitchToPerPortfolio(choice: SwitchToPerPortfolioChoice) {
    const next = buildSwitchToPerPortfolio(portfolios, sharedCash, choice)
    if (!replacePortfolios(next)) {
      setCashModeError('Could not save portfolios.')
      setPendingCashMode(null)
      return
    }
    onPortfolioCashModeChange('perPortfolio')
    setPendingCashMode(null)
    setMessage(
      choice === 'restore'
        ? 'Restored each portfolio’s stashed cash.'
        : 'Applied shared cash to every portfolio.',
    )
    remountApp()
  }

  function requestPositionsMode(next: PortfolioPositionsMode) {
    if (next === portfolioPositionsMode) return
    setPositionsModeError(null)
    if (next === 'shared') {
      const id = openPortfolio?.id ?? portfolios[0]?.id ?? null
      setPositionsSeedPortfolioId(id)
    }
    setPendingPositionsMode(next)
  }

  function confirmSwitchPositionsToShared() {
    const seed = portfolios.find((p) => p.id === positionsSeedPortfolioId)
    if (!seed) {
      setPositionsModeError('Choose a portfolio to seed shared positions.')
      setPendingPositionsMode(null)
      return
    }
    const built = buildSwitchPositionsToShared(portfolios, seed.id)
    if ('error' in built) {
      setPositionsModeError(built.error)
      setPendingPositionsMode(null)
      return
    }
    if (
      !replacePortfolios(built.portfolios) ||
      !replaceSharedPositions(built.sharedPositions)
    ) {
      setPositionsModeError('Could not save portfolio positions.')
      setPendingPositionsMode(null)
      return
    }
    onPortfolioPositionsModeChange('shared')
    setPendingPositionsMode(null)
    setPositionsSeedPortfolioId(null)
    setMessage('Portfolio positions are now shared across all books.')
    remountApp()
  }

  function confirmSwitchPositionsToPerPortfolio(choice: SwitchPositionsToPerPortfolioChoice) {
    const next = buildSwitchPositionsToPerPortfolio(portfolios, sharedPositions, choice)
    if (!replacePortfolios(next)) {
      setPositionsModeError('Could not save portfolios.')
      setPendingPositionsMode(null)
      return
    }
    onPortfolioPositionsModeChange('perPortfolio')
    setPendingPositionsMode(null)
    setMessage(
      choice === 'restore'
        ? 'Restored each portfolio’s stashed positions.'
        : 'Applied shared positions to every portfolio.',
    )
    remountApp()
  }

  return (
    <div className="max-w-xl space-y-5" data-guide-anchor="settings">
      <div className="flex items-start justify-between gap-3">
        <div className="flex items-center gap-1.5">
          <h2 className="text-lg font-semibold text-white">Settings</h2>
          <FeatureGuideButton id="settings" />
</div>
        {onClose && (
          <button type="button" className="btn-ghost !py-1 !text-xs" onClick={onClose}>
            Close
          </button>
        )}
      </div>

      <SettingsPortfolioSection
        busy={busy}
        portfolioCashMode={portfolioCashMode}
        onRequestCashMode={requestCashMode}
        sharedCash={sharedCash}
        cashModeError={cashModeError}
        portfolioPositionsMode={portfolioPositionsMode}
        onRequestPositionsMode={requestPositionsMode}
        positionsModeError={positionsModeError}
        portfolioActualsMode={portfolioActualsMode}
        onRequestActualsMode={requestActualsMode}
        portfolioActuals={portfolioActuals}
        portfolioContributions={portfolioContributions}
        actualsModeError={actualsModeError}
      />

      <section className="panel space-y-3">
        <div className="flex items-center gap-1.5">
          <h3 className="section-title">Browser storage</h3>
</div>
        <p className="text-sm text-white/50">
          Active. Data is mirrored here while you work.
        </p>
      </section>

      <section className="panel space-y-3">
        <div className="flex items-center gap-1.5">
          <h3 className="section-title text-emerald-300/90">Linked data file</h3>
</div>
        {!fsa ? (
          <div className="space-y-2 text-sm text-amber-200/85">
            <p>{linking.unsupportedReason}</p>
            {linking.isAppleMobile ? (
              <p className="text-white/50">
                Tip: Export downloads a file. Import picks a JSON from Files to restore.
              </p>
            ) : null}
          </div>
        ) : (
          <>
            <p className="text-sm text-white/60">
              Status:{' '}
              {status == null ? (
                '…'
              ) : status.linked ? (
                <span className="text-emerald-400/90">
                  Linked — {status.fileName ?? 'financial-model.json'}
                  {status.permission === 'granted' ? (
                    <span className="text-white/40"> · access ok</span>
                  ) : (
                    <span className="text-amber-200/90"> · needs access</span>
                  )}
                </span>
              ) : (
                <span className="text-white/40">Not linked</span>
              )}
            </p>
            {needsRelink && (
              <p className="text-sm text-amber-200/80">
                Pick the same JSON again with <strong className="font-medium text-amber-50">Open /
                link file…</strong> (recommended on Brave and OneDrive). The picker may open
                near your last file when the browser allows.
              </p>
            )}
            {needsAccess && status?.lastError ? (
              <p className="text-sm text-amber-200/80">{status.lastError}</p>
            ) : null}
            {status?.lastError && status.permission === 'granted' ? (
              <p className="text-sm text-amber-200/80">{status.lastError}</p>
            ) : null}
            {needsAccess && error ? (
              <div className="space-y-2 rounded-lg border border-red-500/30 bg-red-500/10 px-3 py-2 text-sm text-red-200">
                <p>{error}</p>
                {allowRelinkHint ? (
                  <button
                    type="button"
                    className="btn-ghost !py-1 !text-xs"
                    disabled={busy}
                    onClick={() => void handleLink()}
                  >
                    Open / link file…
                  </button>
                ) : null}
              </div>
            ) : null}
            <div className="flex flex-wrap gap-2">
              <button
                type="button"
                className={
                  needsRelink ? 'btn-primary !py-1.5 !text-xs' : 'btn-primary !py-1.5 !text-xs'
                }
                disabled={busy}
                onClick={() => void handleLink()}
              >
                {needsRelink ? 'Re-link file…' : 'Open / link file…'}
              </button>
              {needsAccess ? (
                <button
                  type="button"
                  className="btn-ghost !py-1.5 !text-xs text-white/55"
                  disabled={busy}
                  title="Often unreliable in Brave — prefer Re-link file"
                  onClick={() => {
                    const gesture = startLinkedFilePermissionRequest()
                    void completeAllowFileAccess(gesture)
                  }}
                >
                  Try Allow file access…
                </button>
              ) : null}
              <button
                type="button"
                className="btn-ghost !py-1.5 !text-xs"
                disabled={busy}
                onClick={() => void handleCreate()}
              >
                Create new file…
              </button>
              {status?.linked && (
                <>
                  <button
                    type="button"
                    className="btn-ghost !py-1.5 !text-xs"
                    disabled={busy || status.permission !== 'granted'}
                    onClick={() => void handleSaveNow()}
                  >
                    Save now
                  </button>
                  <button
                    type="button"
                    className="btn-ghost !py-1.5 !text-xs text-white/50"
                    disabled={busy}
                    onClick={() => void handleUnlink()}
                  >
                    Unlink
                  </button>
                </>
              )}
            </div>
            <div className="space-y-1.5">
              <div className="flex flex-wrap items-center gap-2">
                <span className="text-xs text-white/50">Auto-save</span>
                <div
                  className="inline-flex gap-1 border-b border-white/10"
                  role="group"
                  aria-label="Linked file auto-save"
                >
                  {(
                    [
                      { id: 'edits-periodic' as const, label: 'Edits + periodic' },
                      { id: 'edits' as const, label: 'Edits only' },
                    ] as const
                  ).map((opt) => (
                    <button
                      key={opt.id}
                      type="button"
                      className={`-mb-px border-b-2 px-2.5 py-1 text-[11px] font-medium transition ${
                        saveMode === opt.id
                          ? 'border-emerald-400 text-white'
                          : 'border-transparent text-white/50 hover:text-white/80'
                      }`}
                      aria-pressed={saveMode === opt.id}
                      onClick={() => {
                        setLinkedSaveMode(opt.id)
                        setSaveMode(opt.id)
                      }}
                    >
                      {opt.label}
                    </button>
                  ))}
                </div>
              </div>
              <p className="text-[11px] leading-snug text-white/40">
                {saveMode === 'edits-periodic'
                  ? 'Writes ~4s after you stop typing, and at least every 30s while you keep editing.'
                  : 'Writes ~4s after you stop typing. No extra writes while you keep editing.'}
              </p>
            </div>
          </>
        )}

        <AccountsSection
          catalog={catalog}
          busy={busy}
          onError={setError}
          onMessage={setMessage}
          onChanged={finishChange}
        />
      </section>

      <section className="panel space-y-3">
        <div className="flex items-center gap-1.5">
          <h3 className="section-title">Export / Import</h3>
</div>
        {exportPrimary ? (
          <p className="text-sm text-white/50">
            Primary backup on this device: export a JSON, store it in Files, import when you need
            it back.
          </p>
        ) : null}
        {pendingImport?.kind === 'snapshot' ? (
          <div className="space-y-2 rounded-lg border border-white/10 bg-white/[0.03] px-3 py-2.5">
            <p className="text-sm text-white/70">
              Import “{pendingImport.name}” as a new account, or replace the current one?
            </p>
            <div className="flex flex-wrap gap-2">
              <button
                type="button"
                className={accountCount > 1 ? 'btn-primary !py-1.5 !text-xs' : 'btn-ghost !py-1.5 !text-xs'}
                disabled={busy}
                onClick={() => confirmAddSnapshot(pendingImport.name, pendingImport.parsed)}
              >
                Add as new account
              </button>
              <button
                type="button"
                className={accountCount > 1 ? 'btn-ghost !py-1.5 !text-xs' : 'btn-primary !py-1.5 !text-xs'}
                disabled={busy}
                onClick={() => confirmReplaceSnapshot(pendingImport.parsed)}
              >
                Replace this account
              </button>
              <button
                type="button"
                className="btn-ghost !py-1.5 !text-xs text-white/45"
                onClick={() => setPendingImport(null)}
              >
                Cancel
              </button>
            </div>
          </div>
        ) : null}
        {pendingImport?.kind === 'catalog' ? (
          <div className="space-y-2 rounded-lg border border-white/10 bg-white/[0.03] px-3 py-2.5">
            <p className="text-sm text-white/70">
              This file has{' '}
              {pendingImport.parsed.catalog.accounts.length +
                pendingImport.parsed.skippedAccounts.length}{' '}
              account
              {pendingImport.parsed.catalog.accounts.length +
                pendingImport.parsed.skippedAccounts.length ===
              1
                ? ''
                : 's'}
              ; {pendingImport.parsed.catalog.accounts.length} will import
              {pendingImport.parsed.skippedAccounts.length > 0
                ? ` and ${pendingImport.parsed.skippedAccounts.length} will be skipped (invalid snapshots)`
                : ''}
              . Replace every account in this browser?
            </p>
            {pendingImport.parsed.skippedAccounts.length > 0 ? (
              <ul className="list-inside list-disc space-y-0.5 text-xs text-amber-200/90">
                {pendingImport.parsed.skippedAccounts.map((s) => (
                  <li key={`${s.label}:${s.reason}`}>
                    {s.label} — {s.reason}
                  </li>
                ))}
              </ul>
            ) : null}
            <div className="flex flex-wrap gap-2">
              <button
                type="button"
                className="btn-primary !py-1.5 !text-xs"
                disabled={busy}
                onClick={() => confirmReplaceAll(pendingImport.parsed)}
              >
                Replace all
              </button>
              <button
                type="button"
                className="btn-ghost !py-1.5 !text-xs text-white/45"
                onClick={() => setPendingImport(null)}
              >
                Cancel
              </button>
            </div>
          </div>
        ) : null}
        <div className="flex flex-wrap gap-2">
          <button
            type="button"
            className="btn-primary !py-1.5 !text-xs"
            disabled={busy}
            onClick={handleExport}
          >
            Export JSON
          </button>
          {multi ? (
            <button
              type="button"
              className="btn-ghost !py-1.5 !text-xs"
              disabled={busy}
              onClick={handleExportAll}
            >
              Export all
            </button>
          ) : null}
          <button
            type="button"
            className="btn-ghost !py-1.5 !text-xs"
            disabled={busy}
            onClick={() => fileInputRef.current?.click()}
          >
            Import JSON…
          </button>
          <input
            ref={fileInputRef}
            type="file"
            accept="application/json,.json,text/json"
            className="hidden"
            onChange={(e) => {
              const f = e.target.files?.[0]
              e.target.value = ''
              if (f) void handleImportFile(f)
            }}
          />
          <button
            type="button"
            className="btn-ghost !py-1.5 !text-xs"
            disabled={busy}
            onClick={handleExportTables}
          >
            Export tables
          </button>
        </div>
      </section>

      {error && (
        <p className="rounded-lg border border-red-500/30 bg-red-500/10 px-3 py-2 text-sm text-red-300">
          {error}
        </p>
      )}
      {message && (
        <p className="rounded-lg border border-emerald-500/25 bg-emerald-500/10 px-3 py-2 text-sm text-emerald-200/90">
          {message}
        </p>
      )}

      {pendingPositionsMode === 'shared' && portfolioPositionsMode !== 'shared' ? (
        <ConfirmDialog
          title="Use shared portfolio positions?"
          danger={false}
          confirmLabel="Use shared positions"
          cancelLabel="Cancel"
          onClose={() => {
            setPendingPositionsMode(null)
            setPositionsSeedPortfolioId(null)
          }}
          onConfirm={confirmSwitchPositionsToShared}
        >
          <p className="leading-relaxed">
            Shared positions start from{' '}
            <select
              className="select-compact mx-0.5 inline-block max-w-[14rem] align-baseline font-semibold text-white"
              value={positionsSeedPortfolioId ?? ''}
              disabled={portfolios.length === 0}
              aria-label="Portfolio to seed shared positions from"
              onChange={(e) => setPositionsSeedPortfolioId(e.target.value)}
            >
              {portfolios.map((p) => (
                <option key={p.id} value={p.id}>
                  {p.name}
                </option>
              ))}
            </select>
            . Planned buy/sell actions on each book are not shared.
          </p>
          <p>
            Each book’s current holdings are stashed so you can restore them if you switch back to
            separate positions later.
          </p>
        </ConfirmDialog>
      ) : null}

      {pendingCashMode === 'shared' && portfolioCashMode !== 'shared' ? (
        <ConfirmDialog
          title="Use shared portfolio cash?"
          danger={false}
          confirmLabel="Use shared cash"
          cancelLabel="Cancel"
          onClose={() => {
            setPendingCashMode(null)
            setSharedSeedPortfolioId(null)
            setSharedSeedCurrency('USD')
          }}
          onConfirm={confirmSwitchToShared}
        >
          <p className="leading-relaxed">
            Shared cash will start from the cash plan on{' '}
            <select
              className="select-compact mx-0.5 inline-block max-w-[14rem] align-baseline font-semibold text-white"
              value={sharedSeedPortfolioId ?? ''}
              disabled={portfolios.length === 0}
              aria-label="Portfolio to seed shared cash from"
              onChange={(e) => handleSharedSeedPortfolioChange(e.target.value)}
            >
              {portfolios.map((p) => (
                <option key={p.id} value={p.id}>
                  {p.name}
                </option>
              ))}
            </select>
            . Display currency{' '}
            <select
              className="select-compact mx-0.5 inline-block w-auto align-baseline font-semibold text-white"
              value={sharedSeedCurrency}
              aria-label="Shared cash display currency"
              onChange={(e) =>
                setSharedSeedCurrency(e.target.value === 'CHF' ? 'CHF' : 'USD')
              }
            >
              <option value="USD">USD</option>
              <option value="CHF">CHF</option>
            </select>{' '}
            applies to the shared record.
          </p>
          <p>
            Each book’s current cash is stashed so you can restore it if you switch back to
            separate cash later.
          </p>
        </ConfirmDialog>
      ) : null}

      {pendingActualsMode === 'shared' && portfolioActualsMode !== 'shared' ? (
        <ConfirmDialog
          title="Use shared portfolio actuals?"
          danger={false}
          confirmLabel="Use shared actuals"
          cancelLabel="Cancel"
          onClose={() => {
            setPendingActualsMode(null)
            setActualsSeedPortfolioId(null)
            setActualsSeedCurrency('USD')
          }}
          onConfirm={confirmSwitchActualsToShared}
        >
          <p className="leading-relaxed">
            Shared actuals and money-in start from{' '}
            <select
              className="select-compact mx-0.5 inline-block max-w-[14rem] align-baseline font-semibold text-white"
              value={actualsSeedPortfolioId ?? ''}
              disabled={portfolios.length === 0}
              aria-label="Portfolio to seed shared actuals from"
              onChange={(e) => handleActualsSeedPortfolioChange(e.target.value)}
            >
              {portfolios.map((p) => (
                <option key={p.id} value={p.id}>
                  {p.name}
                </option>
              ))}
            </select>
            . Display currency{' '}
            <select
              className="select-compact mx-0.5 inline-block w-auto align-baseline font-semibold text-white"
              value={actualsSeedCurrency}
              aria-label="Shared actuals display currency"
              onChange={(e) =>
                setActualsSeedCurrency(e.target.value === 'CHF' ? 'CHF' : 'USD')
              }
            >
              <option value="USD">USD</option>
              <option value="CHF">CHF</option>
            </select>{' '}
            applies to the shared record (value actuals and money-in).
          </p>
          <p>
            Each book’s current actuals are stashed so you can restore them if you switch back to
            separate actuals later.
          </p>
        </ConfirmDialog>
      ) : null}

      {pendingActualsMode === 'perPortfolio' && portfolioActualsMode === 'shared' ? (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 p-4"
          role="dialog"
          aria-modal="true"
          onClick={() => setPendingActualsMode(null)}
        >
          <div
            className="card w-full max-w-md space-y-4 p-5 shadow-2xl"
            onClick={(e) => e.stopPropagation()}
          >
            <h3 className="text-lg font-semibold text-white">Separate actuals per portfolio</h3>
            <div className="space-y-2 text-sm text-white/65">
              <p>How should each portfolio get its actuals back?</p>
              <p>
                <span className="font-semibold text-white">Restore stashed</span> — put back each
                book’s actuals and money-in from before you turned on shared actuals.
              </p>
              <p>
                <span className="font-semibold text-white">Apply shared to all</span> — copy the
                current shared value actuals and money-in onto every book.
              </p>
            </div>
            <div className="flex flex-wrap justify-end gap-2 pt-1">
              <button
                type="button"
                className="btn-ghost !py-1.5 !text-xs"
                onClick={() => setPendingActualsMode(null)}
              >
                Cancel
              </button>
              <button
                type="button"
                className="btn-ghost !py-1.5 !text-xs"
                onClick={() => confirmSwitchActualsToPerPortfolio('restore')}
              >
                Restore stashed
              </button>
              <button
                type="button"
                className="btn-primary !py-1.5 !text-xs"
                onClick={() => confirmSwitchActualsToPerPortfolio('applyShared')}
              >
                Apply shared to all
              </button>
            </div>
          </div>
        </div>
      ) : null}

      {pendingPositionsMode === 'perPortfolio' && portfolioPositionsMode === 'shared' ? (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 p-4"
          role="dialog"
          aria-modal="true"
          onClick={() => setPendingPositionsMode(null)}
        >
          <div
            className="card w-full max-w-md space-y-4 p-5 shadow-2xl"
            onClick={(e) => e.stopPropagation()}
          >
            <h3 className="text-lg font-semibold text-white">Separate positions per portfolio</h3>
            <div className="space-y-2 text-sm text-white/65">
              <p>How should each portfolio get its holdings back?</p>
              <p>
                <span className="font-semibold text-white">Restore stashed</span> — put back each
                book’s positions from before you turned on shared positions.
              </p>
              <p>
                <span className="font-semibold text-white">Apply shared to all</span> — copy the
                current shared holdings onto every book (holding ids remapped per book; actions
                unchanged).
              </p>
            </div>
            <div className="flex flex-wrap justify-end gap-2 pt-1">
              <button
                type="button"
                className="btn-ghost !py-1.5 !text-xs"
                onClick={() => setPendingPositionsMode(null)}
              >
                Cancel
              </button>
              <button
                type="button"
                className="btn-ghost !py-1.5 !text-xs"
                onClick={() => confirmSwitchPositionsToPerPortfolio('restore')}
              >
                Restore stashed
              </button>
              <button
                type="button"
                className="btn-primary !py-1.5 !text-xs"
                onClick={() => confirmSwitchPositionsToPerPortfolio('applyShared')}
              >
                Apply shared to all
              </button>
            </div>
          </div>
        </div>
      ) : null}

      {pendingCashMode === 'perPortfolio' && portfolioCashMode === 'shared' ? (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 p-4"
          role="dialog"
          aria-modal="true"
          onClick={() => setPendingCashMode(null)}
        >
          <div
            className="card w-full max-w-md space-y-4 p-5 shadow-2xl"
            onClick={(e) => e.stopPropagation()}
          >
            <h3 className="text-lg font-semibold text-white">Separate cash per portfolio</h3>
            <div className="space-y-2 text-sm text-white/65">
              <p>How should each portfolio get its cash plan back?</p>
              <p>
                <span className="font-semibold text-white">Restore stashed</span> — put back each
                book’s cash from before you turned on shared cash.
              </p>
              <p>
                <span className="font-semibold text-white">Apply shared to all</span> — copy the
                current shared cash plan onto every book (new deposit row ids per book).
              </p>
            </div>
            <div className="flex flex-wrap justify-end gap-2 pt-1">
              <button
                type="button"
                className="btn-ghost !py-1.5 !text-xs"
                onClick={() => setPendingCashMode(null)}
              >
                Cancel
              </button>
              <button
                type="button"
                className="btn-ghost !py-1.5 !text-xs"
                onClick={() => confirmSwitchToPerPortfolio('restore')}
              >
                Restore stashed
              </button>
              <button
                type="button"
                className="btn-primary !py-1.5 !text-xs"
                onClick={() => confirmSwitchToPerPortfolio('applyShared')}
              >
                Apply shared to all
              </button>
            </div>
          </div>
        </div>
      ) : null}
    </div>
  )
}

function AccountsSection({
  catalog,
  busy,
  onError,
  onMessage,
  onChanged,
}: {
  catalog: AccountCatalog | null
  busy: boolean
  onError: (msg: string | null) => void
  onMessage: (msg: string) => void
  onChanged: () => void
}) {
  const multi = (catalog?.accounts.length ?? 1) > 1
  const [pendingDelete, setPendingDelete] = useState<{ id: string; name: string } | null>(
    null,
  )

  function handleNew() {
    onError(null)
    createEmptyAccount()
    onMessage('Created an empty account. Open it when you want a blank model — this one stays as-is.')
    onChanged()
  }

  function handleOpen(id: string) {
    onError(null)
    const result = switchAccount(id)
    if (!result.ok) {
      onError(result.error)
      return
    }
    onChanged()
  }

  function handleDuplicate(id: string) {
    onError(null)
    const result = duplicateAccount(id)
    if ('error' in result) {
      onError(result.error)
      return
    }
    onMessage('Duplicated account.')
    onChanged()
  }

  function handleDelete(id: string, name: string) {
    setPendingDelete({ id, name })
  }

  function confirmPendingDelete() {
    if (!pendingDelete) return
    onError(null)
    const result = deleteAccount(pendingDelete.id)
    setPendingDelete(null)
    if ('error' in result) {
      onError(result.error)
      return
    }
    onMessage('Deleted account.')
    onChanged()
  }

  function handleLoadExample(id: string | null) {
    onError(null)
    const result = fillAccountWithExample(id)
    if (!result.ok) {
      onError(result.error)
      return
    }
    onMessage('Loaded example data into this account.')
    onChanged()
  }

  function handleRename(id: string | null, name: string) {
    const cat = catalog ?? ensureCatalog()
    const target =
      id && cat.accounts.some((a) => a.id === id) ? id : cat.selectedId
    renameAccount(target, name)
    onChanged()
  }

  const rows = catalog?.accounts ?? [
    { id: '', name: DEFAULT_ACCOUNT_NAME, active: true },
  ]

  return (
    <div className="space-y-2 border-t border-white/10 pt-4">
      <div className="flex items-center gap-1.5">
        <h4 className="text-[11px] font-semibold tracking-wide text-white/55">Accounts</h4>
</div>
      {!multi ? (
        <p className="text-[11px] leading-snug text-white/40">
          This save file has only this account — the model you are in.
        </p>
      ) : null}
      <ul className={multi ? 'divide-y divide-white/[0.06]' : undefined}>
        {rows.map((a) => {
          const active = catalog ? a.id === catalog.selectedId : true
          const snap = 'snapshot' in a ? a.snapshot : undefined
          const empty = !isSnapshotPopulated(
            active ? collectAppData() : (snap ?? collectAppData()),
          )
          return (
            <li key={a.id || 'current'}>
              <AccountRow
                id={a.id}
                name={a.name}
                active={active}
                empty={empty}
                multi={multi}
                busy={busy}
                onOpen={() => a.id && handleOpen(a.id)}
                onRename={(name) => handleRename(a.id || null, name)}
                onDuplicate={() => a.id && handleDuplicate(a.id)}
                onDelete={() => a.id && handleDelete(a.id, a.name)}
                onLoadExample={() => handleLoadExample(a.id || null)}
              />
            </li>
          )
        })}
      </ul>
      <button
        type="button"
        className="text-[11px] text-white/45 transition hover:text-white/80 disabled:opacity-40"
        disabled={busy}
        onClick={handleNew}
      >
        Add account
      </button>

      {pendingDelete ? (
        <ConfirmDialog
          title="Delete account"
          onClose={() => setPendingDelete(null)}
          onConfirm={confirmPendingDelete}
        >
          <p>
            <span className="font-semibold text-white">{pendingDelete.name}</span>
          </p>
          <p>Deletes this whole model. This cannot be undone.</p>
        </ConfirmDialog>
      ) : null}
    </div>
  )
}

function AccountRow({
  id,
  name,
  active,
  empty,
  multi,
  busy,
  onOpen,
  onRename,
  onDuplicate,
  onDelete,
  onLoadExample,
}: {
  id: string
  name: string
  active: boolean
  empty: boolean
  multi: boolean
  busy: boolean
  onOpen: () => void
  onRename: (name: string) => void
  onDuplicate: () => void
  onDelete: () => void
  onLoadExample: () => void
}) {
  const [draft, setDraft] = useState(name)
  useEffect(() => {
    setDraft(name)
  }, [name])

  return (
    <div className="group flex items-center gap-2.5 py-1.5">
      {multi ? (
        <span
          className={`h-1.5 w-1.5 shrink-0 rounded-full ${
            active ? 'bg-emerald-400' : 'bg-white/15'
          }`}
          aria-hidden
        />
      ) : null}
      <input
        className="min-w-0 flex-1 border-0 border-b border-transparent bg-transparent px-0 py-0.5 text-sm text-white/90 outline-none placeholder:text-white/30 focus:border-emerald-500/40"
        value={draft}
        aria-label={id ? `Account name ${id}` : 'Current account name'}
        onChange={(e) => setDraft(e.target.value)}
        onBlur={() => {
          if (draft.trim() !== name) onRename(draft)
        }}
        onKeyDown={(e) => {
          if (e.key === 'Enter') (e.target as HTMLInputElement).blur()
        }}
      />
      {active ? (
        <span className="shrink-0 text-[11px] text-white/35">Current</span>
      ) : (
        <button
          type="button"
          className="shrink-0 text-[11px] text-white/45 transition hover:text-white/80 disabled:opacity-40"
          disabled={busy}
          onClick={onOpen}
        >
          Open
        </button>
      )}
      {empty ? (
        <button
          type="button"
          className="shrink-0 text-[11px] text-emerald-400/70 transition hover:text-emerald-300 disabled:opacity-40"
          disabled={busy}
          onClick={onLoadExample}
        >
          Load example
        </button>
      ) : null}
      {multi ? (
        <span className="flex shrink-0 gap-2.5 opacity-100 transition sm:opacity-0 sm:group-hover:opacity-100 sm:group-focus-within:opacity-100">
          <button
            type="button"
            className="text-[11px] text-white/40 transition hover:text-white/75 disabled:opacity-40"
            disabled={busy}
            onClick={onDuplicate}
          >
            Duplicate
          </button>
          <button
            type="button"
            className="text-[11px] text-white/35 transition hover:text-red-300/80 disabled:opacity-40"
            disabled={busy}
            onClick={onDelete}
          >
            Delete
          </button>
        </span>
      ) : null}
    </div>
  )
}
