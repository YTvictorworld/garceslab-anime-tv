import { useOpenKeptStream } from "@/features/player/application/playback-session"
import type { StreamStartPorts } from "@/features/stream-start/application/ports"
import { StreamStartPortsContext } from "@/features/stream-start/application/ports-context"
import { streamStartApi } from "@/features/stream-start/infrastructure/stream-start-api"
import * as React from "react"

/**
 * Garceslab Anime: plugs the stream start (the release picker, the file
 * chooser, starting a debrid stream) into the server it is connected to,
 * and into the player, which opens on the stream it left running. A fixed
 * object, made once.
 */
const STREAM_START_PORTS: StreamStartPorts = {
    ...streamStartApi,
    useOpenKeptStream,
}

export function StreamStartProvider({ children }: { children: React.ReactNode }) {
    return <StreamStartPortsContext.Provider value={STREAM_START_PORTS}>{children}</StreamStartPortsContext.Provider>
}
