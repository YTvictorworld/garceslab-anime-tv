/**
 * Garceslab Anime: where the watched "eye" sits next to an episode card on the
 * anime page (design px at 1920×1080, before tvSize). Pure, so a test can
 * check the D-pad moves with the focus engine's own geometry.
 *
 * The eye is drawn inside the card, at the right end of its title line under
 * the art, so it reads as that episode's. On webOS the focus engine treats it
 * as the card's satellite (spatial-navigation.ts): Down from the card reaches
 * it, Up returns, Left / Right move between the eyes of a row. Its button
 * reaches a little past the card's right edge into the gap (a bigger pointer
 * target); it never overlaps the next card. The grid keeps four cards per row.
 */
export const EPISODE_CARD_WIDTH = 410
export const EPISODE_CARD_IMAGE_HEIGHT = 225
/** The grid's gap between cards (TVEpisodeGrid). */
export const EPISODE_GRID_GAP = 20
/** Focused cards scale by this (TVEpisodeCard's useTVFocus). */
export const EPISODE_CARD_FOCUS_SCALE = 1.05

export const WATCHED_EYE = {
    /** The visible round eye. */
    size: 40,
    /** Where the eye's right edge sits, inside the card's right edge. */
    inside: 4,
    /** How far the button reaches past the card's right edge (less than the gap). */
    overhang: 18,
    /** From the card's top: the title line under the art. */
    top: EPISODE_CARD_IMAGE_HEIGHT + 10,
    /** Room kept free at the end of the card's title and subtitle. */
    textInset: 52,
} as const

/** The button's width: the eye plus the part past the card's edge. */
export const WATCHED_EYE_BUTTON_WIDTH = WATCHED_EYE.size + WATCHED_EYE.inside + WATCHED_EYE.overhang

export type LayoutRect = { left: number; top: number; right: number; bottom: number }

export function episodeCardRect(left: number, top: number, focused = false, height = 300): LayoutRect {
    const rect = { left, top, right: left + EPISODE_CARD_WIDTH, bottom: top + height }
    if (!focused) return rect
    const dx = EPISODE_CARD_WIDTH * (EPISODE_CARD_FOCUS_SCALE - 1) / 2
    const dy = height * (EPISODE_CARD_FOCUS_SCALE - 1) / 2
    return { left: rect.left - dx, top: rect.top - dy, right: rect.right + dx, bottom: rect.bottom + dy }
}

/** The eye's button (what the focus engine measures). */
export function watchedEyeRect(cardLeft: number, cardTop: number): LayoutRect {
    const right = cardLeft + EPISODE_CARD_WIDTH + WATCHED_EYE.overhang
    const top = cardTop + WATCHED_EYE.top
    return { left: right - WATCHED_EYE_BUTTON_WIDTH, top, right, bottom: top + WATCHED_EYE.size }
}

/** The visible eye, inside the card. */
export function watchedEyeIconRect(cardLeft: number, cardTop: number): LayoutRect {
    const right = cardLeft + EPISODE_CARD_WIDTH - WATCHED_EYE.inside
    const top = cardTop + WATCHED_EYE.top
    return { left: right - WATCHED_EYE.size, top, right, bottom: top + WATCHED_EYE.size }
}
