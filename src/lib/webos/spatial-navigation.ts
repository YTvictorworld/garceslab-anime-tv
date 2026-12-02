/**
 * D-pad focus engine for the webOS build.
 *
 * react-native-tvos moves focus natively; in a browser every Pressable is a
 * plain focusable <div>, so this module picks the next element geometrically
 * (the same candidate and beam rules Android's FocusFinder uses) and honours
 * the TVFocusGuideView options the app relies on: `trapFocus*`, `autoFocus`
 * (remember the last focused child) and `destinations`.
 */

import { revealSpan } from "./reveal-span.ts"
import { animateScroll, scrollTarget } from "./scroll-animator.ts"

export type Direction = "up" | "down" | "left" | "right"

export type FocusGuideConfig = {
    autoFocus?: boolean
    focusable?: boolean
    trap: Partial<Record<Direction, boolean>>
    destinations?: readonly unknown[]
}

type GuideEntry = {
    config: FocusGuideConfig
    lastFocused: HTMLElement | null
}

const FOCUSABLE_SELECTOR = [
    "[tabindex]:not([tabindex=\"-1\"])",
    "input:not([disabled]):not([type=\"hidden\"])",
    "textarea:not([disabled])",
    "select:not([disabled])",
    "button:not([disabled])",
    "a[href]",
].join(",")

const GUIDE_ATTRIBUTE = "data-tv-guide"
const PREFERRED_ATTRIBUTE = "data-tv-preferred"

const guides = new WeakMap<Element, GuideEntry>()

export function registerFocusGuide(node: HTMLElement, getConfig: () => FocusGuideConfig) {
    const entry: GuideEntry = {
        get config() {
            return getConfig()
        },
        lastFocused: null,
    }
    guides.set(node, entry)
    return () => {
        if (guides.get(node) === entry) guides.delete(node)
    }
}

function isElement(value: unknown): value is HTMLElement {
    return typeof HTMLElement !== "undefined" && value instanceof HTMLElement
}

function isRendered(el: HTMLElement) {
    if (!el.isConnected || el.getClientRects().length === 0) return false
    const rect = el.getBoundingClientRect()
    if (rect.width <= 0 || rect.height <= 0) return false
    return window.getComputedStyle(el).visibility !== "hidden"
}

function insideUnfocusableGuide(el: HTMLElement, root: Element) {
    for (let node = el.parentElement; node && node !== root.parentElement; node = node.parentElement) {
        const entry = guides.get(node)
        if (entry && entry.config.focusable === false) return true
    }
    return false
}

/**
 * Navigators keep inactive screens mounted under the active one (inactive tabs
 * stay laid out at z-index -1) and mark them `aria-hidden`, or on the web
 * (Expo Router's React Navigation since SDK 58) `inert`. The arrow keys must
 * not walk into them, though an explicit focus request still may (except into
 * an inert one, which the browser refuses).
 */
function inHiddenScreen(el: Element) {
    return el.closest("[aria-hidden=\"true\"],[inert]") !== null
}

export function isFocusable(el: unknown, root: Element = document.body): el is HTMLElement {
    if (!isElement(el) || !el.matches(FOCUSABLE_SELECTOR)) return false
    if (el.getAttribute("aria-disabled") === "true") return false
    // focus() does nothing inside an inert screen: picking it would leave focus where it was.
    if (el.closest("[inert]") !== null) return false
    return isRendered(el) && !insideUnfocusableGuide(el, root)
}

/** The active modal (react-native-web renders `aria-modal`), or the document. */
export function getFocusRoot(): HTMLElement {
    const modals = Array.from(document.querySelectorAll<HTMLElement>("[aria-modal=\"true\"]"))
        .filter(isRendered)
    return modals[modals.length - 1] ?? document.body
}

function focusablesIn(scope: Element, root: Element) {
    return Array.from(scope.querySelectorAll<HTMLElement>(FOCUSABLE_SELECTOR))
        .filter(el => isFocusable(el, root))
}

function guidesAround(el: Element, until: Element) {
    const found: HTMLElement[] = []
    for (let node = el.parentElement; node && node !== until.parentElement; node = node.parentElement) {
        if (guides.has(node)) found.push(node)
    }
    return found
}

/** Stops at the first match: checking one costs a style read and an ancestor walk. */
function firstFocusableIn(scope: Element, root: Element) {
    for (const el of Array.from(scope.querySelectorAll<HTMLElement>(FOCUSABLE_SELECTOR))) {
        if (isFocusable(el, root)) return el
    }
    return null
}

function resolveDestination(destinations: readonly unknown[] | undefined, root: Element) {
    for (const destination of destinations ?? []) {
        if (!isElement(destination) || !root.contains(destination)) continue
        if (isFocusable(destination, root)) return destination
        const inner = firstFocusableIn(destination, root)
        if (inner) return inner
    }
    return null
}

///////////////////////////////////////////////////////////////////////////////
// Geometry
///////////////////////////////////////////////////////////////////////////////

type Rect = { left: number; top: number; right: number; bottom: number }

function rectOf(el: Element): Rect {
    const r = el.getBoundingClientRect()
    return { left: r.left, top: r.top, right: r.right, bottom: r.bottom }
}

function isCandidate(from: Rect, to: Rect, direction: Direction) {
    switch (direction) {
        case "left":
            return (from.right > to.right || from.left >= to.right) && from.left > to.left
        case "right":
            return (from.left < to.left || from.right <= to.left) && from.right < to.right
        case "up":
            return (from.bottom > to.bottom || from.top >= to.bottom) && from.top > to.top
        case "down":
            return (from.top < to.top || from.bottom <= to.top) && from.bottom < to.bottom
    }
}

function inBeam(from: Rect, to: Rect, direction: Direction) {
    if (direction === "left" || direction === "right") {
        return to.bottom > from.top && to.top < from.bottom
    }
    return to.right > from.left && to.left < from.right
}

function majorDistance(from: Rect, to: Rect, direction: Direction) {
    switch (direction) {
        case "left":
            return Math.max(0, from.left - to.right)
        case "right":
            return Math.max(0, to.left - from.right)
        case "up":
            return Math.max(0, from.top - to.bottom)
        case "down":
            return Math.max(0, to.top - from.bottom)
    }
}

function minorDistance(from: Rect, to: Rect, direction: Direction) {
    if (direction === "left" || direction === "right") {
        return Math.abs((from.top + from.bottom) / 2 - (to.top + to.bottom) / 2)
    }
    return Math.abs((from.left + from.right) / 2 - (to.left + to.right) / 2)
}

type Ranked<T> = { element: T; beam: boolean; score: number }

/**
 * The elements lying in `direction`, best first. Only geometry is looked at
 * here (one rect each); whether an element can really take focus is checked
 * by the caller in this order, so usually only for the first one. Checking
 * every focusable on the screen up front cost a style and ancestor walk per
 * element on each key press.
 */
/** Exported for tests (the eye next to episode cards). */
export function rankCandidates<T extends Element>(from: Rect, elements: Iterable<T>, direction: Direction): Ranked<T>[] {
    const ranked: Ranked<T>[] = []
    for (const element of elements) {
        const rect = rectOf(element)
        if (rect.right - rect.left <= 0 || rect.bottom - rect.top <= 0) continue
        if (!isCandidate(from, rect, direction)) continue

        const beam = inBeam(from, rect, direction)
        const major = majorDistance(from, rect, direction)
        const minor = minorDistance(from, rect, direction)
        // Elements sharing the row/column always win over diagonal ones.
        const score = beam ? major * 1000 + minor : 13 * major * major + minor * minor
        ranked.push({ element, beam, score })
    }
    // Stable: equal scores keep document order, as before.
    return ranked.sort((a, b) => Number(b.beam) - Number(a.beam) || a.score - b.score)
}

///////////////////////////////////////////////////////////////////////////////
// Satellites: a small control that belongs to another one (an episode card's
// watched eye, drawn under the card's art). It is reached only from its anchor
// with Down and left with Up, so Left / Right between anchors never stop on
// it and the keys match where it is drawn.
///////////////////////////////////////////////////////////////////////////////

const satelliteAnchors = new WeakMap<Element, Element>()
const anchorSatellites = new WeakMap<Element, Element>()

/** Links `satellite` to `anchor` (see above). Returns the unlink. */
export function registerFocusSatellite(satellite: HTMLElement, anchor: HTMLElement) {
    satelliteAnchors.set(satellite, anchor)
    anchorSatellites.set(anchor, satellite)
    return () => {
        if (satelliteAnchors.get(satellite) === anchor) satelliteAnchors.delete(satellite)
        if (anchorSatellites.get(anchor) === satellite) anchorSatellites.delete(anchor)
    }
}

export type SatelliteLinks<T> = {
    anchorOf: (el: T) => T | null | undefined
    satelliteOf: (el: T) => T | null | undefined
}

/** A fixed target, or where to search from and among what (nothing found: no move). */
export type SatellitePlan<T> = { target: T } | { from: Rect; candidates: T[] }

/**
 * How a move from `current` treats satellites. Exported for tests.
 * - From an anchor: Down goes to its satellite; other keys skip satellites.
 * - From a satellite: Up returns to its anchor; Down continues as Down from
 *   the anchor did; Left / Right go only to other satellites (the eyes of the
 *   neighbouring episodes in a row), else nowhere.
 * - From anything else: satellites are not candidates.
 */
export function satellitePlan<T extends Element>(current: T, elements: T[], direction: Direction, links: SatelliteLinks<T>): SatellitePlan<T> {
    const isSatellite = (el: T) => !!links.anchorOf(el)
    const anchor = links.anchorOf(current)
    if (anchor) {
        if (direction === "up") return { target: anchor }
        if (direction === "down") {
            return { from: rectOf(anchor), candidates: elements.filter(el => el !== anchor && !isSatellite(el)) }
        }
        return { from: rectOf(current), candidates: elements.filter(el => el !== current && isSatellite(el)) }
    }
    const satellite = links.satelliteOf(current)
    if (satellite && direction === "down") return { target: satellite }
    return { from: rectOf(current), candidates: elements.filter(el => !isSatellite(el)) }
}

const domSatelliteLinks: SatelliteLinks<HTMLElement> = {
    anchorOf: el => satelliteAnchors.get(el) as HTMLElement | undefined,
    satelliteOf: el => anchorSatellites.get(el) as HTMLElement | undefined,
}

///////////////////////////////////////////////////////////////////////////////
// Focusing
///////////////////////////////////////////////////////////////////////////////

function isScrollable(el: HTMLElement, axis: "x" | "y") {
    const style = window.getComputedStyle(el)
    const overflow = axis === "x" ? style.overflowX : style.overflowY
    if (overflow !== "auto" && overflow !== "scroll") return false
    return axis === "x" ? el.scrollWidth > el.clientWidth + 1 : el.scrollHeight > el.clientHeight + 1
}

/** The nearest ancestor that scrolls along `axis`, if any. */
export function scrollableAncestor(el: Element, axis: "x" | "y"): HTMLElement | null {
    for (let node = el.parentElement; node && node !== document.documentElement; node = node.parentElement) {
        if (isScrollable(node, axis)) return node
    }
    return null
}

/** The nearest ancestor that scrolls at all, with the axes it scrolls along. */
export function nearestScroller(el: Element): { node: HTMLElement; x: boolean; y: boolean } | null {
    for (let node: Element | null = el; node && node !== document.documentElement; node = node.parentElement) {
        if (!isElement(node)) continue
        const x = isScrollable(node, "x")
        const y = isScrollable(node, "y")
        if (x || y) return { node, x, y }
    }
    return null
}

/**
 * Scrolls every scrollable ancestor so the element sits away from the edges.
 * Measured against where each scroller is heading rather than where it is,
 * so presses arriving mid-scroll (a held key) extend the movement instead of
 * overshooting it.
 */
export function revealElement(el: HTMLElement) {
    const target = el.getBoundingClientRect()

    for (let node = el.parentElement; node && node !== document.documentElement; node = node.parentElement) {
        const scrollX = isScrollable(node, "x")
        const scrollY = isScrollable(node, "y")
        if (!scrollX && !scrollY) continue

        const box = node.getBoundingClientRect()
        const heading = scrollTarget(node)
        const next: { x?: number; y?: number } = {}

        if (scrollX) {
            // Where the element sits in the scroller's content.
            const left = target.left - box.left + node.scrollLeft
            const margin = Math.min(box.width * 0.12, 160)
            next.x = revealSpan(heading.x, node.clientWidth, left, left + target.width, margin)
        }
        if (scrollY) {
            const top = target.top - box.top + node.scrollTop
            const margin = Math.min(box.height * 0.2, 200)
            // Anything on the first screen brings the page back to its top (see revealSpan).
            next.y = revealSpan(heading.y, node.clientHeight, top, top + target.height, margin, true)
        }

        if ((next.x ?? heading.x) !== heading.x || (next.y ?? heading.y) !== heading.y) {
            animateScroll(node, next)
        }
    }
}

export function focusElement(el: HTMLElement, options: { reveal?: boolean } = {}) {
    const root = getFocusRoot()
    const target = isFocusable(el, root) ? el : firstFocusableIn(el, root)
    if (!target) return false

    target.focus({ preventScroll: true })
    if (options.reveal !== false) revealElement(target)
    return document.activeElement === target
}

function readingOrder(a: HTMLElement, b: HTMLElement) {
    const ra = a.getBoundingClientRect()
    const rb = b.getBoundingClientRect()
    return Math.round(ra.top - rb.top) || Math.round(ra.left - rb.left)
}

/** Focuses something sensible when nothing (or something outside the active modal) has focus. */
export function focusInitial() {
    const root = getFocusRoot()
    const all = focusablesIn(root, root).filter(el => !inHiddenScreen(el))
    if (all.length === 0) return false

    const preferred = all.filter(el => el.hasAttribute(PREFERRED_ATTRIBUTE))
    if (preferred.length > 0) return focusElement(preferred[preferred.length - 1])

    const onScreen = all.filter((el) => {
        const r = el.getBoundingClientRect()
        return r.bottom > 0 && r.right > 0 && r.top < window.innerHeight && r.left < window.innerWidth
    })
    return focusElement((onScreen.length > 0 ? onScreen : all).sort(readingOrder)[0])
}

/**
 * The focused element, or null when focus is nowhere the D-pad can see: on
 * <body>, outside the active modal, or left behind on a screen the navigator
 * has since hidden (Back from a tab, a screen under a pushed one). OK must not
 * press a control there, and the arrow keys start over on the visible screen.
 */
export function getFocusedElement() {
    const active = document.activeElement
    if (!isElement(active) || active === document.body) return null
    const root = getFocusRoot()
    return root.contains(active) && !inHiddenScreen(active) ? active : null
}

/**
 * Moves focus one step. Returns false when there is nowhere to go, which
 * mirrors the native engine leaving focus where it is.
 */
export function moveFocus(direction: Direction, options: { reveal?: boolean } = {}): boolean {
    const root = getFocusRoot()
    const current = getFocusedElement()
    if (!current) return focusInitial()

    // A guide trapping this direction keeps the search inside it.
    let scope: Element = root
    for (const guide of guidesAround(current, root)) {
        if (guides.get(guide)?.config.trap[direction]) {
            scope = guide
            break
        }
    }

    const elements: HTMLElement[] = Array.from(scope.querySelectorAll<HTMLElement>(FOCUSABLE_SELECTOR))
        .filter(el => el !== current && !current.contains(el))
    // Guides with destinations act as focusable regions even when empty.
    for (const guide of Array.from(scope.querySelectorAll<HTMLElement>(`[${GUIDE_ATTRIBUTE}]`))) {
        if (guides.get(guide)?.config.destinations?.length && !guide.contains(current)) elements.push(guide)
    }

    // Satellites (an episode card's eye): fixed moves, or a narrower search.
    const plan = satellitePlan(current, elements, direction, domSatelliteLinks)
    if ("target" in plan) {
        const target = plan.target
        if (scope.contains(target) && isFocusable(target, root) && !inHiddenScreen(target)) return focusElement(target, options)
    }
    const from = "target" in plan ? rectOf(current) : plan.from
    const searchable = "target" in plan ? elements : plan.candidates

    const pick = (candidates: HTMLElement[]) => {
        for (const { element } of rankCandidates(from, candidates, direction)) {
            const usable = element.hasAttribute(GUIDE_ATTRIBUTE) && !element.matches(FOCUSABLE_SELECTOR)
                ? isRendered(element)
                : isFocusable(element, root)
            if (usable && !inHiddenScreen(element)) return element
        }
        return null
    }

    // Up and down stay in the page that scrolls under the floating nav bar (and
    // the home screen's search button) while it has rows that way: a row scrolled
    // out of sight above is farther than the bar on screen, which took focus
    // halfway up the page. At the top of the page they reach the bar as before.
    let best: HTMLElement | null = null
    if (direction === "up" || direction === "down") {
        const page = scrollableAncestor(current, "y")
        if (page && scope.contains(page)) best = pick(searchable.filter(el => page.contains(el)))
    }
    if (!best) best = pick(searchable)
    if (!best) return false

    return focusElement(redirectIntoGuides(best, current, root), options)
}

/** Most single steps a page turn takes; virtualized lists only render a few screens anyway. */
const MAX_PAGE_STEPS = 40

/**
 * Moves focus about one screen up or down inside the vertical scroller
 * around the focused element (CH+/CH- on the remote). Returns false when
 * focus is not in a scroller, so the caller can leave the key alone.
 */
export function pageFocus(direction: "up" | "down"): boolean {
    const start = getFocusedElement()
    if (!start) return false
    const scroller = scrollableAncestor(start, "y")
    if (!scroller) return false

    const startTop = start.getBoundingClientRect().top
    const distance = scroller.clientHeight * 0.8
    let last = start

    for (let i = 0; i < MAX_PAGE_STEPS; i++) {
        if (!moveFocus(direction, { reveal: false })) break
        const next = getFocusedElement()
        if (!next || next === last) break
        if (!scroller.contains(next)) {
            // Stepped out of the list (into a nav bar or header): stay on its edge.
            last.focus({ preventScroll: true })
            break
        }
        last = next
        if (Math.abs(next.getBoundingClientRect().top - startTop) >= distance) break
    }

    if (last !== start) revealElement(last)
    return true
}

/** Applies `destinations` / `autoFocus` of guides that focus is entering. */
function redirectIntoGuides(target: HTMLElement, from: HTMLElement, root: Element): HTMLElement {
    const entering = [target, ...guidesAround(target, root)]
        .filter(node => guides.has(node) && !node.contains(from))
        .reverse()

    for (const guide of entering) {
        const entry = guides.get(guide)!
        const destination = resolveDestination(entry.config.destinations, root)
        if (destination) return destination

        if (entry.config.autoFocus) {
            const last = entry.lastFocused
            if (last && guide.contains(last) && isFocusable(last, root)) return last
            const first = firstFocusableIn(guide, root)
            if (first) return first
        }
    }

    return target
}

/** Remembers the last focused child of every `autoFocus` guide. */
export function trackFocus(el: Element) {
    for (let node = el.parentElement; node; node = node.parentElement) {
        const entry = guides.get(node)
        if (entry?.config.autoFocus && isElement(el)) entry.lastFocused = el
    }
}

export const FOCUS_ATTRIBUTES = {
    guide: GUIDE_ATTRIBUTE,
    preferred: PREFERRED_ATTRIBUTE,
}
