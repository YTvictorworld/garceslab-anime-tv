import type { PlayerPorts } from "../application/ports"
import { usePlayerEventListener } from "./session"

/**
 * The player's ports that talk to the server. A fixed object, so the player
 * always calls the same hooks; src/composition/providers/player-provider.tsx
 * puts it in the feature's context.
 */
export const playerApi: PlayerPorts = {
    useServerEvents: usePlayerEventListener,
}
