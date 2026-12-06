export function hasPerformanceHeldMismatchWarnings(
  warnings: string[] | undefined,
): boolean {
  return (warnings?.length ?? 0) > 0
}

function symbolFromHeldMismatchLine(line: string): string | null {
  const idx = line.indexOf(':')
  if (idx <= 0) return null
  return line.slice(0, idx).trim()
}

/** One-line summary for the Performance tab banner (empty when no warnings). */
export function performanceHeldMismatchSummary(warnings: string[]): string {
  if (warnings.length === 0) return ''
  if (warnings.length === 1) {
    return warnings[0]!
  }
  const symbols = new Set<string>()
  for (const w of warnings) {
    const sym = symbolFromHeldMismatchLine(w)
    if (sym) symbols.add(sym)
  }
  const count = symbols.size > 0 ? symbols.size : warnings.length
  const label = count === 1 ? 'symbol' : 'symbols'
  return `${count} ${label}: trade ledger share counts differ from Positions. Chart marks use Positions — P&L uses the ledger.`
}