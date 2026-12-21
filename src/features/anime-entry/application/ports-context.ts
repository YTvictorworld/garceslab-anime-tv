import * as React from "react"
import type { AnimeEntryPorts } from "./ports.ts"

/**
 * The anime page's own context: which implementation of its ports the page
 * uses. src/composition/providers/anime-entry-provider.tsx fills it for the app.
 */
export const AnimeEntryPortsContext = React.createContext<AnimeEntryPorts | null>(null)

export function useAnimeEntryPorts(): AnimeEntryPorts {
    const ports = React.useContext(AnimeEntryPortsContext)
    if (!ports) throw new Error("Anime page: no AnimeEntryProvider above this component (src/composition/providers)")
    return ports
}
