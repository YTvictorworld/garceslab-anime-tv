import * as React from "react"
import type { HomePorts } from "./ports.ts"

/**
 * The home screen's own context: which implementation of its ports the screen
 * uses. src/composition/providers/home-provider.tsx fills it for the app.
 */
export const HomePortsContext = React.createContext<HomePorts | null>(null)

export function useHomePorts(): HomePorts {
    const ports = React.useContext(HomePortsContext)
    if (!ports) throw new Error("Home: no HomeProvider above this component (src/composition/providers)")
    return ports
}
