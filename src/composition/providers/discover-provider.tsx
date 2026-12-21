import type { DiscoverPorts } from "@/features/discover/application/ports"
import { DiscoverPortsContext } from "@/features/discover/application/ports-context"
import { discoverApi } from "@/features/discover/infrastructure/discover-api"
import * as React from "react"

/**
 * Garceslab Anime: plugs Discover into the server it is connected to (the
 * AniList lists of its shelves). A fixed object, made once.
 */
const DISCOVER_PORTS: DiscoverPorts = discoverApi

export function DiscoverProvider({ children }: { children: React.ReactNode }) {
    return <DiscoverPortsContext.Provider value={DISCOVER_PORTS}>{children}</DiscoverPortsContext.Provider>
}
