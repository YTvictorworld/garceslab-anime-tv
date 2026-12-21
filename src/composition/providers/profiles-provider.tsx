import { ProfilesPortsContext } from "@/features/profiles/application/ports-context"
import type { ProfilesPorts } from "@/features/profiles/application/ports"
import { profilesApi } from "@/features/profiles/infrastructure/profiles-api"
import { endKeptStream } from "@/lib/player/kept-direct-stream"
import { startProfilePlayerPrefsSync } from "@/lib/player/player-prefs-remote"
import * as React from "react"

/**
 * Garceslab Anime: plugs the profile screens into the server (the profile
 * list, avatars, status, and the profile requests) and into the player, which
 * ends its kept stream when a profile is left and loads the entered profile's
 * player preferences. A fixed object: it doesn't depend on the server URL,
 * which the screens pass to each request, as before.
 */
const PROFILES_PORTS: ProfilesPorts = {
    ...profilesApi,
    endKeptStream: () => endKeptStream("terminate"),
    startPlayerPrefsSync: startProfilePlayerPrefsSync,
}

export function ProfilesProvider({ children }: { children: React.ReactNode }) {
    return <ProfilesPortsContext.Provider value={PROFILES_PORTS}>{children}</ProfilesPortsContext.Provider>
}
