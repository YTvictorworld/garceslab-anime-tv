/**
 * Garceslab Anime: what a stream start waits for before its request goes out.
 * Leaving an episode ends its viewer session on the server (manual tracking's
 * cancel). A start of the same episode sent before that request lands is
 * ended with it: the server cancels a start whose viewer session ended
 * ("Retry via server" after a failed direct play spun forever, #127). So the
 * leaving request is held here, and the next start waits for it, at most
 * `maxWaitMs` (a request that hangs never holds a start for long).
 *
 * Generic (no feature): the player holds, the stream start waits. Kept free of
 * React Native so it can be unit tested.
 */

export type StartGate = {
    /** A request the next start must wait for (an ended viewer session). */
    hold: (pending: Promise<unknown>) => void
    /** Resolves once every held request settled, or after `maxWaitMs`. */
    whenClear: () => Promise<void>
    /** Requests still held. */
    pending: () => number
    /** When the last held request settled (0: never), and when the last start went out (0: never). */
    lastSettledAt: () => number
    noteStartSent: (now?: number) => void
    lastStartSentAt: () => number
}

export const START_GATE_MAX_WAIT_MS = 5_000

export function createStartGate(deps: {
    setTimer?: (fn: () => void, ms: number) => unknown
    clearTimer?: (handle: unknown) => void
    maxWaitMs?: number
    now?: () => number
} = {}): StartGate {
    const held = new Set<Promise<unknown>>()
    let settledAt = 0
    let sentAt = 0
    // The monotonic clock: a TV's wall clock can jump back when it syncs at power-on.
    const now = deps.now ?? (() => performance.now())
    const setTimer = deps.setTimer ?? ((fn, ms) => setTimeout(fn, ms))
    const clearTimer = deps.clearTimer ?? (handle => clearTimeout(handle as ReturnType<typeof setTimeout>))
    const maxWaitMs = deps.maxWaitMs ?? START_GATE_MAX_WAIT_MS
    return {
        hold(pending) {
            const settled = pending.then(() => undefined, () => undefined)
            held.add(settled)
            void settled.then(() => {
                held.delete(settled)
                settledAt = now()
            })
        },
        whenClear() {
            if (held.size === 0) return Promise.resolve()
            return new Promise<void>((resolve) => {
                const timer = setTimer(resolve, maxWaitMs)
                void Promise.all(Array.from(held)).then(() => {
                    clearTimer(timer)
                    resolve()
                })
            })
        },
        pending: () => held.size,
        lastSettledAt: () => settledAt,
        noteStartSent: (at = now()) => {
            sentAt = at
        },
        lastStartSentAt: () => sentAt,
    }
}

/** The app's gate: the player holds the viewer session it ends, the next debrid start waits for it. */
export const streamStartGate = createStartGate()

/**
 * Whether a quiet "stopped" (the server ended a start with this TV's own viewer session) can be
 * the start in flight's: only when the last ending request settled after that start went out (the
 * start's wait was cut at its cap). A start sent after every ending request settled can't be it.
 */
export function stoppedMayBeCurrentStart(gate: Pick<StartGate, "lastSettledAt" | "lastStartSentAt">): boolean {
    return gate.lastSettledAt() >= gate.lastStartSentAt()
}

/** A start that hears nothing from the server for this long is taken as gone (a start the server cancelled). */
export const START_SILENCE_MS = 90_000

/** Whether a start waiting for its stream has heard nothing for too long (`lastProgressAt`: the start, or the server's last step). */
export function startIsSilent(lastProgressAt: number, now: number, limitMs = START_SILENCE_MS): boolean {
    return now - lastProgressAt >= limitMs
}
