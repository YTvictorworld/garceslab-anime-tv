import { usePlayerPorts } from "./ports-context.ts"

/**
 * Listens for the server's playback and stream events and opens the player
 * (the WebSocket wiring is in ../infrastructure/session.ts, reached through
 * the port). Mounted once, by the signed-in layout.
 */
export function usePlayerEventListener() {
    usePlayerPorts().useServerEvents()
}
