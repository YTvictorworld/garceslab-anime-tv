/**
 * Holding the start of playback for something the source still needs, with
 * a hard cap (direct play: the first subtitle lines, issue #58).
 *
 * The <video> loads and buffers as usual; only play() waits. It is released
 * when `hold.ready` settles, or `hold.maxWaitMs` after the video could start
 * on its own (`canplay`), whichever comes first. If `canplay` doesn't come
 * `beforeReadyLimitMs` after the hold began (a TV that stops buffering while
 * paused), it is released then: the video never waits on the hold for long.
 * Kept free of the DOM so the tests load it.
 */
import type { MpvStartHold, MpvStartHoldRelease } from "../MpvPlayer.types"

/** Past this without `canplay`, a held start is released anyway. */
export const START_HOLD_BEFORE_READY_LIMIT_MS = 4000

export type StartHoldTimers = {
    now: () => number
    setTimeout: (callback: () => void, ms: number) => unknown
    clearTimeout: (handle: unknown) => void
}

const realTimers: StartHoldTimers = {
    now: () => Date.now(),
    setTimeout: (callback, ms) => setTimeout(callback, ms),
    clearTimeout: handle => clearTimeout(handle as ReturnType<typeof setTimeout>),
}

export type StartHoldController = {
    /** The video can play (`canplay`, or readyState ≥ 3): the cap starts counting. */
    videoReady: () => void
    /** The viewer (or the app) played or paused: no automatic start any more. */
    cancel: () => void
    isHolding: () => boolean
}

/**
 * Starts holding: `start` is called once, on release ("ready" or "cap");
 * never after `cancel`. `hold.onRelease` hears every outcome.
 */
export function createStartHold(
    hold: MpvStartHold,
    start: () => void,
    options: { timers?: StartHoldTimers; beforeReadyLimitMs?: number } = {},
): StartHoldController {
    const timers = options.timers ?? realTimers
    const began = timers.now()
    let readyAt: number | null = null
    let capTimer: unknown = null
    let holding = true

    const finish = (reason: MpvStartHoldRelease["reason"]) => {
        if (!holding) return
        holding = false
        if (capTimer !== null) timers.clearTimeout(capTimer)
        timers.clearTimeout(limitTimer)
        const at = timers.now()
        // The time the start was really held: from when the video could have started.
        const waitedMs = readyAt === null ? 0 : Math.max(0, at - readyAt)
        try {
            hold.onRelease?.({ reason, waitedMs, heldMs: at - began })
        } catch {
            // A listener's failure must not keep the video from starting.
        }
        if (reason !== "cancelled") start()
    }

    const limitTimer = timers.setTimeout(() => {
        if (readyAt === null) finish("cap")
    }, options.beforeReadyLimitMs ?? START_HOLD_BEFORE_READY_LIMIT_MS)
    hold.ready.then(() => finish("ready"), () => finish("ready"))

    return {
        videoReady: () => {
            if (!holding || readyAt !== null) return
            readyAt = timers.now()
            capTimer = timers.setTimeout(() => finish("cap"), Math.max(0, hold.maxWaitMs))
        },
        cancel: () => finish("cancelled"),
        isHolding: () => holding,
    }
}
