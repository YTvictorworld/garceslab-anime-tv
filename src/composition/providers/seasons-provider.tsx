import { useServerAuthToken, useServerUrl } from "@/atoms/server.atoms"
import { SeasonsPortsContext } from "@/features/seasons/application/ports-context"
import { createSeasonsApi } from "@/features/seasons/infrastructure/seasons-api"
import { useQueryClient } from "@tanstack/react-query"
import * as React from "react"

/**
 * Garceslab Anime: plugs the seasons row into the server it is connected to
 * (AniList's anime details, through the server) and into the app's React
 * Query cache, where the anime page's Details tab may already have the entry.
 */
export function SeasonsProvider({ children }: { children: React.ReactNode }) {
    const serverUrl = useServerUrl()
    const authToken = useServerAuthToken()
    const queryClient = useQueryClient()
    const ports = React.useMemo(() => createSeasonsApi(serverUrl, authToken, queryClient), [serverUrl, authToken, queryClient])
    return <SeasonsPortsContext.Provider value={ports}>{children}</SeasonsPortsContext.Provider>
}
