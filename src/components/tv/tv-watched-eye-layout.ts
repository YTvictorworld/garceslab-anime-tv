/**
 * Garceslab Anime: where the watched "eye" sits next to an episode card on the
 * anime page (design px at 1920×1080, before tvSize). Pure, so a test can
 * check the D-pad moves with the focus engine's own geometry.
 *
 * The eye sits at the right end of the card's title line and reaches past the
 * card's right edge, into the gap before the next card: the focus engine only
 * goes Right to an element whose right edge is further right than the
 * focused card's, and a focused card is scaled 1.05 (about 10 px wider on
 * each side). The grid keeps four cards per row.
 */
export const EPISODE_CARD_WIDTH = 410
export const EPISODE_CARD_IMAGE_HEIGHT = 225
/** The grid's gap between cards (TVEpisodeGrid). */
export const EPISODE_GRID_GAP = 20
/** Focused cards scale by this (TVEpisodeCard's useTVFocus). */
export const EPISODE_CARD_FOCUS_SCALE = 1.05

export const WATCHED_EYE = {
    size: 40,
    /** How far it reaches past the card's right edge (less than the gap). */
    overhang: 18,
    /** From the card's top: the title line under the art. */
    top: EPISODE_CARD_IMAGE_HEIGHT + 10,
    /** Room kept free at the end of the card's title and subtitle. */
    textInset: 30,
} as const

export type LayoutRect = { left: number; top: number; right: number; bottom: number }

export function episodeCardRect(left: number, top: number, focused = false, height = 300): LayoutRect {
    const rect = { left, top, right: left + EPISODE_CARD_WIDTH, bottom: top + height }
    if (!focused) return rect
    const dx = EPISODE_CARD_WIDTH * (EPISODE_CARD_FOCUS_SCALE - 1) / 2
    const dy = height * (EPISODE_CARD_FOCUS_SCALE - 1) / 2
    return { left: rect.left - dx, top: rect.top - dy, right: rect.right + dx, bottom: rect.bottom + dy }
}

export function watchedEyeRect(cardLeft: number, cardTop: number): LayoutRect {
    const right = cardLeft + EPISODE_CARD_WIDTH + WATCHED_EYE.overhang
    const top = cardTop + WATCHED_EYE.top
    return { left: right - WATCHED_EYE.size, top, right, bottom: top + WATCHED_EYE.size }
}
