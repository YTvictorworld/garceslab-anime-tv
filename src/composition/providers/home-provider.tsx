import type { HomePorts } from "@/features/home/application/ports"
import { HomePortsContext } from "@/features/home/application/ports-context"
import { homeApi } from "@/features/home/infrastructure/home-api"
import * as React from "react"

/**
 * Garceslab Anime: plugs the home screen into the server it is connected to
 * (the watch history, the library with Continue watching, AniList's trending
 * shows). Its search button opens the search route, whose screen is
 * @/features/search's. A fixed object, made once.
 */
const HOME_PORTS: HomePorts = homeApi

export function HomeProvider({ children }: { children: React.ReactNode }) {
    return <HomePortsContext.Provider value={HOME_PORTS}>{children}</HomePortsContext.Provider>
}
