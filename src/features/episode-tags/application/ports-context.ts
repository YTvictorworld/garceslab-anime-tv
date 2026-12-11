import * as React from "react"
import type { EpisodeTagsPorts } from "./ports.ts"

/**
 * The episode tags feature's own context: which implementation of its ports
 * the data hooks use. src/composition/providers/episode-tags-provider.tsx
 * fills it for the app; a test fills it with a fake.
 */
export const EpisodeTagsPortsContext = React.createContext<EpisodeTagsPorts | null>(null)

export function useEpisodeTagsPorts(): EpisodeTagsPorts {
    const ports = React.useContext(EpisodeTagsPortsContext)
    if (!ports) throw new Error("Episode tags: no EpisodeTagsProvider above this component (src/composition/providers)")
    return ports
}
