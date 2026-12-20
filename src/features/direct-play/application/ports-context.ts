import * as React from "react"
import type { DirectPlayPorts } from "./ports.ts"

/**
 * The direct play feature's own context: which implementation of its ports
 * it uses. src/composition/providers/direct-play-provider.tsx fills it for
 * the app.
 */
export const DirectPlayPortsContext = React.createContext<DirectPlayPorts | null>(null)

/** Direct play's session and error handler, for the player's webOS playback plan. */
export function useDirectPlayPorts(): DirectPlayPorts {
    const ports = React.useContext(DirectPlayPortsContext)
    if (!ports) throw new Error("Direct play: no DirectPlayProvider above this component (src/composition/providers)")
    return ports
}
