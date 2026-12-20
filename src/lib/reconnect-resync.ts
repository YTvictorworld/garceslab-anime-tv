/**
 * TV #121: what the TV refreshes when its live connection to the server comes back. Events sent
 * while it was down are lost (a finished episode, a list change, a stream's state), so on a
 * reconnect, not on the first connection, the key data is read again.
 *
 * Not on every reconnect, though: a flapping connection (the provider retries the first time at
 * once) would refresh everything again and again. At most one re-sync per RESYNC_MIN_GAP_MS,
 * and none for a reconnect the app made itself right away (the server assigned a new client id
 * and the socket was reopened), unless that took longer than PLANNED_RECONNECT_MAX_MS.
 *
 * Kept free of React Native so it can be unit tested (tests/reconnect-resync.test.ts).
 */

/** The shortest time between two re-syncs. */
export const RESYNC_MIN_GAP_MS = 15_000
/** A reconnect the app asked for that is back within this is not an outage. */
export const PLANNED_RECONNECT_MAX_MS = 3_000

export type ReconnectUpdate = {
    /** Defaults to Date.now(). */
    now?: number
    /** The app closed the socket itself to reopen it (a new client id). */
    planned?: boolean
}

export type ReconnectTracker = {
    /** Feeds the connection state; true when this change is a reconnect that needs a re-sync. */
    update: (connected: boolean, options?: ReconnectUpdate) => boolean
}

export function createReconnectTracker(minGapMs = RESYNC_MIN_GAP_MS): ReconnectTracker {
    let everConnected = false
    let connected = false
    let droppedAt: number | null = null
    let lastResyncAt: number | null = null
    return {
        update: (next, options = {}) => {
            const now = options.now ?? Date.now()
            const reconnected = next && !connected && everConnected
            if (!next && connected) droppedAt = now
            if (next) everConnected = true
            connected = next
            if (!reconnected) return false
            const outageMs = droppedAt === null ? 0 : now - droppedAt
            if (options.planned && outageMs < PLANNED_RECONNECT_MAX_MS) return false
            if (lastResyncAt !== null && now - lastResyncAt < minGapMs) return false
            lastResyncAt = now
            return true
        },
    }
}
