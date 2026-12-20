import { PlayerPortsContext } from "@/features/player/application/ports-context"
import { playerApi } from "@/features/player/infrastructure/player-api"
import * as React from "react"

/**
 * Garceslab Anime: plugs the player into the server it is connected to: its
 * playback and stream events over the WebSocket.
 */
export function PlayerProvider({ children }: { children: React.ReactNode }) {
    return <PlayerPortsContext.Provider value={playerApi}>{children}</PlayerPortsContext.Provider>
}
