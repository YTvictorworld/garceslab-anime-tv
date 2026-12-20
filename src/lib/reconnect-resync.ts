/**
 * TV #121: what the TV refreshes when its live connection to the server comes back. Events sent
 * while it was down are lost (a finished episode, a list change, a stream's state), so on a
 * reconnect, not on the first connection, the key data is read again.
 *
 * Kept free of React Native so it can be unit tested (tests/reconnect-resync.test.ts).
 */

export type ReconnectTracker = {
    /** Feeds the connection state; true when this change is a reconnect that needs a re-sync. */
    update: (connected: boolean) => boolean
}

export function createReconnectTracker(): ReconnectTracker {
    let everConnected = false
    let connected = false
    return {
        update: (next) => {
            const reconnected = next && !connected && everConnected
            if (next) everConnected = true
            connected = next
            return reconnected
        },
    }
}
