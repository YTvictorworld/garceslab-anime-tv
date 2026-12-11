import * as React from "react"
import type { SearchPorts } from "./ports.ts"

/**
 * The search feature's own context: which implementation of its ports the
 * data hooks and screens use. src/composition/providers/search-provider.tsx
 * fills it for the app; a test fills it with a fake.
 */
export const SearchPortsContext = React.createContext<SearchPorts | null>(null)

export function useSearchPorts(): SearchPorts {
    const ports = React.useContext(SearchPortsContext)
    if (!ports) throw new Error("Search: no SearchProvider above this component (src/composition/providers)")
    return ports
}
