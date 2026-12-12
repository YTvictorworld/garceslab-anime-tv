import { useServerUrl } from "@/atoms/server.atoms"
import type { TVUpdatesPorts } from "@/features/tv-updates/application/ports"
import { TVUpdatesPortsContext } from "@/features/tv-updates/application/ports-context"
import { createTVUpdatesApi } from "@/features/tv-updates/infrastructure/tv-updates-api"
import { toast } from "@/lib/utils/toast"
import { isTizenDevice } from "@/lib/webos/tizen-platform"
import * as React from "react"
import { Platform } from "react-native"

/** The updater installs over webOS Developer Mode: only the LG build shows update UI. */
const TV_UPDATES_SUPPORTED = Platform.OS === "web" && !isTizenDevice()

function notify(kind: "info" | "error", message: string) {
    if (kind === "info") toast.info(message)
    else toast.error(message)
}

/**
 * Garceslab Anime: plugs TV updates into the server it is connected to (its
 * proxy for the self-hoster's updater) and into the app's toasts, and says
 * whether this build shows update UI at all (docs/features/tv-updates.md).
 */
export function TVUpdatesProvider({ children }: { children: React.ReactNode }) {
    const serverUrl = useServerUrl()
    const ports = React.useMemo<TVUpdatesPorts>(
        () => ({ ...createTVUpdatesApi(serverUrl), supported: TV_UPDATES_SUPPORTED, notify }),
        [serverUrl],
    )
    return <TVUpdatesPortsContext.Provider value={ports}>{children}</TVUpdatesPortsContext.Provider>
}
