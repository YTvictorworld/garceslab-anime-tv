import { useServerUrl } from "@/atoms/server.atoms"
import { MyListsPortsContext, MyListsScreenPortsContext } from "@/features/my-lists/application/ports-context"
import { createMyListsApi } from "@/features/my-lists/infrastructure/my-lists-api"
import { myListsScreenApi } from "@/features/my-lists/infrastructure/my-lists-screen-api"
import * as React from "react"

/**
 * Garceslab Anime: plugs my-lists into the server it is connected to. Nothing
 * is asked until a screen uses its data hooks. The My Lists screen's port is a
 * fixed object, made once.
 */
export function MyListsProvider({ children }: { children: React.ReactNode }) {
    const serverUrl = useServerUrl()
    const ports = React.useMemo(() => createMyListsApi(serverUrl), [serverUrl])
    return (
        <MyListsPortsContext.Provider value={ports}>
            <MyListsScreenPortsContext.Provider value={myListsScreenApi}>{children}</MyListsScreenPortsContext.Provider>
        </MyListsPortsContext.Provider>
    )
}
