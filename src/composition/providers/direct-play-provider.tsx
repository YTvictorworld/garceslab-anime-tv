import type { DirectPlayPorts } from "@/features/direct-play/application/ports"
import { DirectPlayPortsContext } from "@/features/direct-play/application/ports-context"
import { createDirectPlayPorts } from "@/features/direct-play/infrastructure/direct-play-session"
import { getPlayerPreferences } from "@/features/player/application/player-preferences"
import { findPreferredTrack } from "@/features/player"
import { probeServerConversion } from "@/lib/player/server-conversion"
import { useServerUrl } from "@/atoms/server.atoms"
import * as React from "react"

/**
 * Garceslab Anime: plugs direct play (the webOS session that plays a debrid
 * link on the TV and reads its subtitles) into the player's preferences,
 * which it reads when a session starts. The player's webOS playback plan
 * uses it through this context. A fixed object, made once.
 */
const DIRECT_PLAY_PORTS: DirectPlayPorts = createDirectPlayPorts({
    getPlayerPreferences,
    serverConvertsForTV: () => probeServerConversion(),
    preferredAudioTrack: tracks => findPreferredTrack(tracks, getPlayerPreferences().preferredAudioLanguages),
})

export function DirectPlayProvider({ children }: { children: React.ReactNode }) {
    // Whether the server converts for the TV (#100) is known before the first episode plays.
    const serverUrl = useServerUrl()
    React.useEffect(() => {
        if (serverUrl) void probeServerConversion(serverUrl)
    }, [serverUrl])
    return <DirectPlayPortsContext.Provider value={DIRECT_PLAY_PORTS}>{children}</DirectPlayPortsContext.Provider>
}
