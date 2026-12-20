import { StreamStartPortsContext } from "@/features/stream-start/application/ports-context"
import { streamStartApi } from "@/features/stream-start/infrastructure/stream-start-api"
import * as React from "react"

/**
 * Garceslab Anime: plugs the stream start (the release picker, the file
 * chooser, starting a debrid stream) into the server it is connected to.
 * A fixed object, made once.
 */
export function StreamStartProvider({ children }: { children: React.ReactNode }) {
    return <StreamStartPortsContext.Provider value={streamStartApi}>{children}</StreamStartPortsContext.Provider>
}
