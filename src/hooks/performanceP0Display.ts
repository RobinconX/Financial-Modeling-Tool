export type PerformanceP0DisplaySlice = {
  returnProgression: unknown
  snapshotTwr: unknown
  peakPortfolio: unknown
  capitalStats: unknown
}

/** Only surface P0 numbers when they match the active compute cache key (avoids scope leakage). */
export function performanceP0DisplayForKey<T extends PerformanceP0DisplaySlice>(
  p0CacheKey: string,
  p0Result: T | null,
  p0ResultKey: string | null,
  staleP0: T | null,
  staleP0Key: string | null,
): T | null {
  if (p0Result != null && p0ResultKey === p0CacheKey) return p0Result
  if (staleP0 != null && staleP0Key === p0CacheKey) return staleP0
  return null
}