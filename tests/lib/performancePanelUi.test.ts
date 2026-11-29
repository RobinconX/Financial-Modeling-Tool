import { beforeEach, describe, expect, it } from 'vitest'
import {
  loadPerformanceOptionsUi,
  performanceOptionsUiKey,
  savePerformanceOptionsUi,
} from '../../src/lib/performancePanelUi'

const store = new Map<string, string>()

describe('performancePanelUi', () => {
  beforeEach(() => {
    store.clear()
    Object.defineProperty(globalThis, 'localStorage', {
      configurable: true,
      value: {
        getItem: (k: string) => store.get(k) ?? null,
        setItem: (k: string, v: string) => {
          store.set(k, String(v))
        },
        removeItem: (k: string) => {
          store.delete(k)
        },
      },
    })
  })

  it('defaults options sections to collapsed', () => {
    expect(loadPerformanceOptionsUi('book-a')).toEqual({
      optionsPnlOpen: false,
      optionsByUnderlyingOpen: false,
    })
  })

  it('persists expand state per book', () => {
    savePerformanceOptionsUi('book-a', {
      optionsPnlOpen: true,
      optionsByUnderlyingOpen: false,
    })
    savePerformanceOptionsUi('book-b', {
      optionsPnlOpen: false,
      optionsByUnderlyingOpen: true,
    })
    expect(loadPerformanceOptionsUi('book-a').optionsPnlOpen).toBe(true)
    expect(loadPerformanceOptionsUi('book-b').optionsByUnderlyingOpen).toBe(true)
    expect(performanceOptionsUiKey('book-a')).toContain('book-a')
  })
})