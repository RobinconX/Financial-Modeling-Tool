export type AnchorAlign = 'start' | 'center' | 'end'
export type AnchorSide = 'top' | 'bottom'

export type PanelPosition = { top: number; left: number; side: AnchorSide }

const VIEWPORT_PAD = 8
const GAP = 6

/** Position a fixed panel near an anchor rect, flipping to stay in the viewport. */
export function computeAnchoredPanelPosition(
  anchor: Pick<DOMRect, 'top' | 'bottom' | 'left' | 'right' | 'width'>,
  panelW: number,
  panelH: number,
  opts: {
    align?: AnchorAlign
    side?: AnchorSide
    viewportW?: number
    viewportH?: number
  } = {},
): PanelPosition {
  const align = opts.align ?? 'end'
  let side = opts.side ?? 'bottom'
  const viewportW = opts.viewportW ?? (typeof window !== 'undefined' ? window.innerWidth : 400)
  const viewportH = opts.viewportH ?? (typeof window !== 'undefined' ? window.innerHeight : 800)
  const maxW = viewportW - VIEWPORT_PAD * 2
  const maxH = viewportH - VIEWPORT_PAD * 2

  const spaceBelow = viewportH - anchor.bottom - GAP
  const spaceAbove = anchor.top - GAP
  if (side === 'top' && panelH > spaceAbove && spaceBelow > spaceAbove) {
    side = 'bottom'
  } else if (side === 'bottom' && panelH > spaceBelow && spaceAbove > spaceBelow) {
    side = 'top'
  }

  let left =
    align === 'end'
      ? anchor.right - panelW
      : align === 'center'
        ? anchor.left + anchor.width / 2 - panelW / 2
        : anchor.left
  left = Math.max(VIEWPORT_PAD, Math.min(left, viewportW - panelW - VIEWPORT_PAD))

  let top = side === 'bottom' ? anchor.bottom + GAP : anchor.top - GAP - panelH
  top = Math.max(VIEWPORT_PAD, Math.min(top, viewportH - panelH - VIEWPORT_PAD))

  if (panelH > maxH) top = VIEWPORT_PAD
  if (panelW > maxW) left = VIEWPORT_PAD

  return { top, left, side }
}

export { VIEWPORT_PAD, GAP }