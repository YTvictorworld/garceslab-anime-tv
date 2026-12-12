import * as React from "react"
import type { MyListsPorts } from "./ports.ts"

/**
 * The my-lists feature's own context: which implementation of its ports the
 * data hooks use. src/composition/providers/my-lists-provider.tsx fills it for
 * the app; a test fills it with a fake.
 */
export const MyListsPortsContext = React.createContext<MyListsPorts | null>(null)

export function useMyListsPorts(): MyListsPorts {
    const ports = React.useContext(MyListsPortsContext)
    if (!ports) throw new Error("My lists: no MyListsProvider above this component (src/composition/providers)")
    return ports
}
