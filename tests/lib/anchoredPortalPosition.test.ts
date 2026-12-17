import { describe, expect, it } from 'vitest'
import { computeAnchoredPanelPosition } from '../../src/components/common/anchoredPortalPosition'

describe('computeAnchoredPanelPosition', () => {
  const anchor = { top: 100, bottom: 130, left: 200, right: 240, width: 40 }

  it('places panel below anchor aligned to end by default', () => {
    const pos = computeAnchoredPanelPosition(anchor, 200, 120, {
      align: 'end',
      side: 'bottom',
      viewportW: 400,
      viewportH: 600,
    })
    expect(pos.side).toBe('bottom')
    expect(pos.top).toBe(anchor.bottom + 6)
    expect(pos.left).toBe(anchor.right - 200)
  })

  it('flips to top when there is not enough space below', () => {
    const pos = computeAnchoredPanelPosition(
      { top: 500, bottom: 530, left: 50, right: 90, width: 40 },
      180,
      200,
      { side: 'bottom', viewportW: 400, viewportH: 560 },
    )
    expect(pos.side).toBe('top')
    expect(pos.top).toBeLessThan(500)
  })

  it('clamps horizontal position inside the viewport', () => {
    const pos = computeAnchoredPanelPosition(
      { top: 40, bottom: 70, left: 5, right: 25, width: 20 },
      300,
      100,
      { align: 'start', side: 'bottom', viewportW: 320, viewportH: 600 },
    )
    expect(pos.left).toBeGreaterThanOrEqual(8)
    expect(pos.left + 300).toBeLessThanOrEqual(320 - 8)
  })
})