import type { AnimeEntryPorts } from "@/features/anime-entry/application/ports"
import { AnimeEntryPortsContext } from "@/features/anime-entry/application/ports-context"
import { animeEntryApi } from "@/features/anime-entry/infrastructure/anime-entry-api"
import * as React from "react"

/**
 * Garceslab Anime: plugs the anime page into the server it is connected to
 * (the watch history, AniList's page of the anime). A fixed object, made once.
 */
const ANIME_ENTRY_PORTS: AnimeEntryPorts = animeEntryApi

export function AnimeEntryProvider({ children }: { children: React.ReactNode }) {
    return <AnimeEntryPortsContext.Provider value={ANIME_ENTRY_PORTS}>{children}</AnimeEntryPortsContext.Provider>
}
