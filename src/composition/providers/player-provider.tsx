import { saveEpisodeProgress } from "@/components/tv/tv-episode-actions"
import { getPlayerPreferences } from "@/features/player/application/player-preferences"
import type { PlayerPorts } from "@/features/player/application/ports"
import { PlayerPortsContext } from "@/features/player/application/ports-context"
import { createPlayerApi } from "@/features/player/infrastructure/player-api"
import * as React from "react"

/**
 * Garceslab Anime: plugs the player into the server it is connected to (its
 * playback and stream events, progress and viewer sessions, the completion
 * saves) and into the anime page's episode actions, whose list progress save
 * the player's eye uses. A fixed object, made once.
 */
const PLAYER_PORTS: PlayerPorts = {
    ...createPlayerApi({ externalPlayerTemplate: () => getPlayerPreferences().externalPlayerTemplate }),
    saveEpisodeProgress,
}

export function PlayerProvider({ children }: { children: React.ReactNode }) {
    return <PlayerPortsContext.Provider value={PLAYER_PORTS}>{children}</PlayerPortsContext.Provider>
}
