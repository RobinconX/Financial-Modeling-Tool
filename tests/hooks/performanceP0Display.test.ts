import { describe, expect, it } from 'vitest'
import { performanceP0DisplayForKey } from '../../src/hooks/performanceP0Display'

describe('performanceP0DisplayForKey', () => {
  const slice = { returnProgression: {}, snapshotTwr: {}, peakPortfolio: {}, capitalStats: { x: 1 } }

  it('returns null when neither result matches the key', () => {
    expect(performanceP0DisplayForKey('b', null, null, slice, 'a')).toBeNull()
    expect(performanceP0DisplayForKey('b', slice, 'a', slice, 'a')).toBeNull()
  })

  it('prefers committed result on matching key', () => {
    expect(performanceP0DisplayForKey('k', slice, 'k', null, null)).toBe(slice)
  })

  it('falls back to stale on matching key', () => {
    expect(performanceP0DisplayForKey('k', null, null, slice, 'k')).toBe(slice)
  })
})