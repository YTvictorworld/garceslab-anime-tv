import { useServerUrl } from "@/atoms/server.atoms"
import { MyListsPortsContext } from "@/features/my-lists/application/ports-context"
import { createMyListsApi } from "@/features/my-lists/infrastructure/my-lists-api"
import * as React from "react"

/**
 * Garceslab Anime: plugs my-lists into the server it is connected to. Nothing
 * is asked until a screen uses its data hooks.
 */
export function MyListsProvider({ children }: { children: React.ReactNode }) {
    const serverUrl = useServerUrl()
    const ports = React.useMemo(() => createMyListsApi(serverUrl), [serverUrl])
    return <MyListsPortsContext.Provider value={ports}>{children}</MyListsPortsContext.Provider>
}
