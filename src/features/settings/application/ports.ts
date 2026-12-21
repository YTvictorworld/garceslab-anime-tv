/** The live connection's state (the WebSocket to the server). */
export type LiveConnectionState = "idle" | "connecting" | "connected" | "disconnected"

/** How the last live connection ended. */
export type LiveConnectionClose = { code: number; reason: string }

/** Who opened the current live connection: the app's webOS service ("relay") or the page itself. */
export type LiveConnectionTransport = "relay" | "browser"

/**
 * What the TV's Settings screen needs from outside the feature: the live
 * connection's state for the diagnostics rows, whether the server refuses it,
 * and the connection test. src/composition/providers/settings-provider.tsx
 * puts the app's implementation in the feature's context (ports-context.ts).
 *
 * Its members are hooks around the app's own atoms and plain functions around
 * the server request, in a fixed object, so the screen reads the same state in
 * the same order as before it moved into the feature.
 */
export type SettingsPorts = {
    /** The live connection's state. */
    useLiveConnectionState(): LiveConnectionState
    /** How the last live connection ended, or null. */
    useLiveConnectionLastClose(): LiveConnectionClose | null
    /** Who opened the current live connection, or null. */
    useLiveConnectionTransport(): LiveConnectionTransport | null
    /**
     * Reads the server's status and gives the check "does the server refuse
     * this TV's live connection until it has a password?", to call when needed.
     */
    useLiveConnectionRefused(): () => boolean
    /** What to tell the viewer when the server refuses the live connection. */
    liveConnectionNeedsPasswordMessage: string
    /** Asks the server's status once (the connection test); rejects with the request's error. */
    testServerConnection(serverUrl: string): Promise<unknown>
}
