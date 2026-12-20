/**
 * What the player needs from outside the feature.
 * src/composition/providers/player-provider.tsx puts the app's implementation
 * in the feature's context (ports-context.ts).
 *
 * Its members are hooks: the player's server wiring (events over the
 * WebSocket, the server's queries and mutations) runs inside React, the same
 * as before it moved into the feature. The implementation is a fixed object,
 * so a component always calls the same hooks in the same order.
 */
export type PlayerPorts = {
    /**
     * Listens to the server's playback and stream events over the WebSocket
     * and opens the player (mounted once, by the signed-in layout).
     */
    useServerEvents(): void
}
