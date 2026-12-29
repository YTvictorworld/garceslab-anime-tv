/**
 * Which stream start is in flight. Every torrent/debrid start gets an id
 * when it begins; opening the player, a failure or a cancel ends it. A step
 * that finishes later (the TV's release check, a resume probe) only goes on
 * when its start is still the current one, and the TV's start cards only
 * trust "preparing" and status messages while a start they pressed is current.
 *
 * Kept free of React Native and jotai so it can be unit tested.
 */

import { isQuietStartError } from "@/shared/utils/server-errors"

export type StreamStartRegistry = {
    /** Begins a new start, which replaces any other, and returns its id. */
    begin: () => number
    /** Ends the current start (only `id`, when given). */
    end: (id?: number) => void
    /** The start in flight, or null. */
    current: () => number | null
    isCurrent: (id: number) => boolean
    /** The id of the last start begun (0 before any): starts after a press have a larger id. */
    lastIssued: () => number
    /** The start `id` sent its request to the server (a debrid start), after the TV's own release check. */
    markRequestSent: (id: number) => void
    /** Whether start `id` sent its request: before that, a server failure event can only be an earlier start's. */
    requestSent: (id: number) => boolean
    subscribe: (listener: () => void) => () => void
}

export function createStreamStartRegistry(): StreamStartRegistry {
    let current: number | null = null
    let last = 0
    let sent: number | null = null
    const listeners = new Set<() => void>()
    const notify = () => {
        for (const listener of listeners) listener()
    }
    return {
        begin: () => {
            current = ++last
            notify()
            return current
        },
        end: (id) => {
            if (current === null || (id !== undefined && id !== current)) return
            current = null
            notify()
        },
        current: () => current,
        isCurrent: id => current === id,
        lastIssued: () => last,
        markRequestSent: (id) => {
            sent = id
        },
        requestSent: id => sent === id,
        subscribe: (listener) => {
            listeners.add(listener)
            return () => {
                listeners.delete(listener)
            }
        },
    }
}

export const streamStarts = createStreamStartRegistry()

/**
 * Whether a server "the stream failed" event (it carries no start id) is the start in flight's:
 * only once that start sent its request. While the TV still runs its own release check, the event
 * is an earlier start's (one that just failed, or was cancelled) and must not fail the new one.
 * With no start in flight it is applied as before.
 */
export function failureEventApplies(starts: Pick<StreamStartRegistry, "current" | "requestSent">): boolean {
    const current = starts.current()
    return current === null || starts.requestSent(current)
}

export type StartPreconditions = {
    /** This controller's own start for the entry is still running. */
    selectionLocked?: boolean
    /** A stream the player left is being checked (resume). */
    resuming?: boolean
    /** The TV is checking the releases auto-select would pick. */
    checkingRelease?: boolean
    hasAniDBEpisode?: boolean
    mediaId?: number
}

/** Why a stream can't start now, or null. The live connection is checked after these. */
export function startBlockReason(p: StartPreconditions): string | null {
    if (p.selectionLocked) return "Another episode is already starting"
    if (p.resuming) return "The stream the player left is being resumed"
    if (p.checkingRelease) return "Already checking the releases for a start"
    if (p.hasAniDBEpisode === false) return "This episode isn't mapped to AniDB, so it can't be streamed"
    if (p.mediaId !== undefined && !p.mediaId) return "The show isn't loaded"
    return null
}

/**
 * The last stream start that failed, and whether the server said another try can work
 * (`retryable` of its structured error, TV #19; undefined when it didn't say). The player reads
 * it before sending a failed direct retry through the server: a start the server refused for
 * good (no sources, not signed in to the debrid service) would only fail again.
 *
 * `startId` is the start that failed (null when the failure didn't say). The player asks only
 * for a failure of a start begun after its retry was requested, so the failure of another start
 * (an earlier episode, a start from the anime page) can't block its fallback.
 */
export type StartFailure = { retryable: boolean | undefined; at: number; startId: number | null }

let lastStartFailure: StartFailure | null = null

/** A failure older than this belongs to another start. */
export const START_FAILURE_RECENT_MS = 30_000

export function recordStartFailure(retryable: boolean | undefined, now: number = Date.now(), startId: number | null = null) {
    lastStartFailure = { retryable, at: now, startId }
}

/**
 * The last failure, if it happened within `withinMs` and, when `startedAfter` is given, belongs
 * to a start whose id is larger (begun after that point); consumes it.
 */
export function takeStartFailure(withinMs: number, now: number = Date.now(), startedAfter?: number): StartFailure | null {
    const failure = lastStartFailure
    lastStartFailure = null
    if (!failure || now - failure.at > withinMs) return null
    if (startedAfter !== undefined && (failure.startId === null || failure.startId <= startedAfter)) return null
    return failure
}

/**
 * Garceslab Anime (server ≥ 1.3.0): the server stopped this device's start because the device's
 * own viewer session ended (`debrid-stream-state` `status: "stopped"`). Not an error: whoever waits
 * for that start goes back quietly. Kept like the last failure, for the player's loading screen.
 */
let lastQuietStop: { at: number; startId: number | null } | null = null

/** The status of a start the server stopped quietly (no message, no error). */
export const START_STOPPED_STATUS = "stopped"

export function recordQuietStop(now: number = Date.now(), startId: number | null = null) {
    lastQuietStop = { at: now, startId }
}

/** Whether the last start ended by a quiet stop within `withinMs` (begun after `startedAfter`, when given); consumes it. */
export function takeQuietStop(withinMs: number, now: number = Date.now(), startedAfter?: number): boolean {
    const stop = lastQuietStop
    lastQuietStop = null
    if (!stop || now - stop.at > withinMs) return false
    if (startedAfter !== undefined && (stop.startId === null || stop.startId <= startedAfter)) return false
    return true
}

/** Whether to try a failed start again another way: not when the server said it can't work. */
export function shouldRetryAfterStartFailure(failure: StartFailure | null): boolean {
    return failure?.retryable !== false
}

/**
 * What to do with the server's answer to a start request (TV #120):
 * - `ignore`: the start is no longer the current one (cancelled, replaced by a newer start, or
 *   already playing). Its late answer must not touch the newer start's state or show an error.
 * - `quiet`: the current start was replaced on the server (STREAM_START_SUPERSEDED) or the
 *   device's viewing session ended (STREAM_START_SESSION_ENDED): end it without an error.
 * - `apply`: handle it as usual.
 */
export type StartAnswerAction = "apply" | "ignore" | "quiet"

export function startAnswerAction(registry: Pick<StreamStartRegistry, "isCurrent">, startId: number | null, error?: unknown): StartAnswerAction {
    if (startId === null || !registry.isCurrent(startId)) return "ignore"
    if (error !== undefined && isQuietStartError(error)) return "quiet"
    return "apply"
}

/**
 * Whether a cancel's late answer may clear the start state: not when another start began after
 * the cancel was sent (`startAtCancel` is the start that was current then, or null).
 */
export function cancelMayClear(registry: Pick<StreamStartRegistry, "current">, startAtCancel: number | null): boolean {
    const current = registry.current()
    return current === null || current === startAtCancel
}
