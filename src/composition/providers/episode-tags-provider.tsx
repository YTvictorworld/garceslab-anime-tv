import { useServerUrl } from "@/atoms/server.atoms"
import { EpisodeTagsPortsContext } from "@/features/episode-tags/application/ports-context"
import { createEpisodeTagsApi } from "@/features/episode-tags/infrastructure/episode-tags-api"
import * as React from "react"

/**
 * Garceslab Anime: plugs the episode tags feature into the server. Its data
 * hooks ask for tags through this implementation of their ports, for the
 * server the app is connected to.
 */
export function EpisodeTagsProvider({ children }: { children: React.ReactNode }) {
    const serverUrl = useServerUrl()
    const ports = React.useMemo(() => createEpisodeTagsApi(serverUrl), [serverUrl])
    return <EpisodeTagsPortsContext.Provider value={ports}>{children}</EpisodeTagsPortsContext.Provider>
}
