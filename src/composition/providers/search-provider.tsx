import { useServerUrl } from "@/atoms/server.atoms"
import type { SearchPorts } from "@/features/search/application/ports"
import { SearchPortsContext } from "@/features/search/application/ports-context"
import { createSearchApi } from "@/features/search/infrastructure/search-api"
import { router } from "expo-router"
import * as React from "react"

/** From a search result to the anime's page (another feature's route). */
function openAnime(mediaId: number) {
    router.push(`/(app)/entry/anime/${mediaId}`)
}

/**
 * Garceslab Anime: plugs search into the server it is connected to (the
 * AniList search and the title index) and into the anime page, which a result
 * opens.
 */
export function SearchProvider({ children }: { children: React.ReactNode }) {
    const serverUrl = useServerUrl()
    const ports = React.useMemo<SearchPorts>(() => ({ ...createSearchApi(serverUrl), openAnime }), [serverUrl])
    return <SearchPortsContext.Provider value={ports}>{children}</SearchPortsContext.Provider>
}
