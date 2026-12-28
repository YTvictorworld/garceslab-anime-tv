import { useServerUrl } from "@/atoms/server.atoms"
import { SubtitleTranslationPortsContext } from "@/features/subtitle-translation/application/ports-context"
import { createSubtitleTranslationApi } from "@/features/subtitle-translation/infrastructure/subtitle-translation-api"
import * as React from "react"

/**
 * Garceslab Anime: plugs the translated subtitle track into the server the
 * app is connected to (its job lines, state, position and websocket events).
 * The player's webOS playback plan uses it through this context.
 */
export function SubtitleTranslationProvider({ children }: { children: React.ReactNode }) {
    const serverUrl = useServerUrl()
    const ports = React.useMemo(() => createSubtitleTranslationApi(serverUrl), [serverUrl])
    return <SubtitleTranslationPortsContext.Provider value={ports}>{children}</SubtitleTranslationPortsContext.Provider>
}
