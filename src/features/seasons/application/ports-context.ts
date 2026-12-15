import * as React from "react"
import type { SeasonsPorts } from "./ports.ts"

/**
 * The seasons feature's own context: which implementation of its ports the
 * data hook uses. src/composition/providers/seasons-provider.tsx fills it for
 * the app; a test fills it with a fake.
 */
export const SeasonsPortsContext = React.createContext<SeasonsPorts | null>(null)

export function useSeasonsPorts(): SeasonsPorts {
    const ports = React.useContext(SeasonsPortsContext)
    if (!ports) throw new Error("Seasons: no SeasonsProvider above this component (src/composition/providers)")
    return ports
}
