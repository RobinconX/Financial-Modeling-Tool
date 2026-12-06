import type { PerformanceP0Result, PerformanceP1Request } from './performanceComputeBundle'
import type { TwrResult } from './portfolioPerformanceStats'
import { computePerformanceP1 } from './performanceComputeBundle'

const P0_MAX = 12
const P1_MAX = 12

const p0Cache = new Map<string, PerformanceP0Result>()
const p1Cache = new Map<string, Record<string, TwrResult>>()

function touch<K, V>(map: Map<K, V>, key: K, value: V, max: number): void {
  if (map.has(key)) map.delete(key)
  map.set(key, value)
  while (map.size > max) {
    const first = map.keys().next().value
    if (first === undefined) break
    map.delete(first)
  }
}

export function getCachedPerformanceP0(key: string): PerformanceP0Result | undefined {
  const hit = p0Cache.get(key)
  if (!hit) return undefined
  touch(p0Cache, key, hit, P0_MAX)
  return hit
}

export function setCachedPerformanceP0(key: string, value: PerformanceP0Result): void {
  touch(p0Cache, key, value, P0_MAX)
}

export function getCachedPerformanceP1(key: string): Record<string, TwrResult> | undefined {
  const hit = p1Cache.get(key)
  if (!hit) return undefined
  touch(p1Cache, key, hit, P1_MAX)
  return { ...hit }
}

export function setCachedPerformanceP1(key: string, value: Record<string, TwrResult>): void {
  touch(p1Cache, key, value, P1_MAX)
}

/** For tests. */
export function clearPerformanceComputeCache(): void {
  p0Cache.clear()
  p1Cache.clear()
}

export function getOrComputePerformanceP1(
  key: string,
  req: PerformanceP1Request,
): Record<string, TwrResult> {
  const hit = getCachedPerformanceP1(key)
  if (hit) return hit
  const computed = computePerformanceP1(req)
  setCachedPerformanceP1(key, computed)
  return computed
}