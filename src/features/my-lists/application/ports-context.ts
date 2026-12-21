import * as React from "react"
import type { MyListsPorts, MyListsScreenPorts } from "./ports.ts"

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

/**
 * The My Lists screen's context: which implementation of its ports the screen
 * uses. src/composition/providers/my-lists-provider.tsx fills it for the app.
 */
export const MyListsScreenPortsContext = React.createContext<MyListsScreenPorts | null>(null)

export function useMyListsScreenPorts(): MyListsScreenPorts {
    const ports = React.useContext(MyListsScreenPortsContext)
    if (!ports) throw new Error("My lists: no MyListsProvider above this screen (src/composition/providers)")
    return ports
}
