import { buildSeaQuery } from "@/api/client/requests"
import {
    isWebsocketRefusedForOrigin,
    WEBSOCKET_NEEDS_PASSWORD_MESSAGE,
    websocketConnectionStateAtom,
    websocketLastCloseAtom,
    websocketTransportAtom,
} from "@/api/components/websocket-provider"
import { API_ENDPOINTS } from "@/api/generated/endpoints"
import { useServerStatus } from "@/atoms/server.atoms"
import { useAtomValue } from "jotai"
import type { SettingsPorts } from "../application/ports"

/**
 * The Settings screen's port, implemented with the app's own atoms and the
 * server's status request (the same reads and the same request the screen made
 * before it moved into the feature).
 */
export const settingsApi: SettingsPorts = {
    useLiveConnectionState: () => useAtomValue(websocketConnectionStateAtom),
    useLiveConnectionLastClose: () => useAtomValue(websocketLastCloseAtom),
    useLiveConnectionTransport: () => useAtomValue(websocketTransportAtom),
    useLiveConnectionRefused: () => {
        const serverStatus = useServerStatus()
        return () => isWebsocketRefusedForOrigin(serverStatus)
    },
    liveConnectionNeedsPasswordMessage: WEBSOCKET_NEEDS_PASSWORD_MESSAGE,
    testServerConnection: serverUrl => buildSeaQuery({
        serverUrl,
        endpoint: API_ENDPOINTS.STATUS.GetStatus.endpoint,
        method: "GET",
        muteError: true,
        bypassOfflineCheck: true,
    }),
}
