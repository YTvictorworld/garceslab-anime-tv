import * as React from "react"
import type { TVUpdatesPorts } from "./ports.ts"

/**
 * The TV updates feature's own context: which implementation of its ports the
 * data hooks and screens use. src/composition/providers/tv-updates-provider.tsx
 * fills it for the app; a test fills it with a fake.
 */
export const TVUpdatesPortsContext = React.createContext<TVUpdatesPorts | null>(null)

export function useTVUpdatesPorts(): TVUpdatesPorts {
    const ports = React.useContext(TVUpdatesPortsContext)
    if (!ports) throw new Error("TV updates: no TVUpdatesProvider above this component (src/composition/providers)")
    return ports
}

/** Whether this build shows any update UI (only the LG webOS build). */
export function useTVUpdatesSupported(): boolean {
    return useTVUpdatesPorts().supported
}
