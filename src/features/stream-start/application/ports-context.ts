import * as React from "react"
import type { StreamStartPorts } from "./ports.ts"

/**
 * The stream start's own context: which implementation of its ports it
 * uses. src/composition/providers/stream-start-provider.tsx fills it for the app.
 */
export const StreamStartPortsContext = React.createContext<StreamStartPorts | null>(null)

export function useStreamStartPorts(): StreamStartPorts {
    const ports = React.useContext(StreamStartPortsContext)
    if (!ports) throw new Error("Stream start: no StreamStartProvider above this component (src/composition/providers)")
    return ports
}
