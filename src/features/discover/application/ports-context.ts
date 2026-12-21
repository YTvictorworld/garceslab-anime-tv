import * as React from "react"
import type { DiscoverPorts } from "./ports.ts"

/**
 * Discover's own context: which implementation of its ports the screen uses.
 * src/composition/providers/discover-provider.tsx fills it for the app.
 */
export const DiscoverPortsContext = React.createContext<DiscoverPorts | null>(null)

export function useDiscoverPorts(): DiscoverPorts {
    const ports = React.useContext(DiscoverPortsContext)
    if (!ports) throw new Error("Discover: no DiscoverProvider above this component (src/composition/providers)")
    return ports
}
