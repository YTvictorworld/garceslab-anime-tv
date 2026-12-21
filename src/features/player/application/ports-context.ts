import * as React from "react"
import type { PlayerPorts } from "./ports.ts"

/**
 * The player feature's own context: which implementation of its ports it
 * uses. src/composition/providers/player-provider.tsx fills it for the app.
 */
export const PlayerPortsContext = React.createContext<PlayerPorts | null>(null)

export function usePlayerPorts(): PlayerPorts {
    const ports = React.useContext(PlayerPortsContext)
    if (!ports) throw new Error("Player: no PlayerProvider above this component (src/composition/providers)")
    return ports
}
