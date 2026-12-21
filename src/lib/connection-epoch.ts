/**
 * Garceslab Anime (TV #122): counts the live connection's reconnects, so what the app learned
 * about the server before a reconnect can be dropped after it (the server may have restarted or
 * been updated meanwhile). Plain TypeScript, so node --test loads it.
 */
let epoch = 0

/** The number of reconnects so far in this run of the app. */
export function connectionEpoch(): number {
    return epoch
}

/** Called when the live connection comes back after a drop (not on the first connection). */
export function noteReconnect(): void {
    epoch++
}
