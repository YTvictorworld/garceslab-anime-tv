import { getClientIdentity } from "@/api/client/client-identity"
import { LONG_REQUEST_TIMEOUT_MS } from "@/api/client/request-control"
import { buildSeaQuery, useServerMutation } from "@/api/client/requests"
import { isWebsocketRefusedForOrigin, WEBSOCKET_NEEDS_PASSWORD_MESSAGE, websocketConnectedAtom } from "@/api/components/websocket-provider"
import type { SearchTorrent_Variables } from "@/api/generated/endpoint.types"
import { API_ENDPOINTS } from "@/api/generated/endpoints"
import type { Anime_AutoSelectProfile, Torrent_SearchData } from "@/api/generated/types"
import { useGetAnimeEpisodeCollection } from "@/api/hooks/anime.hooks"
import { useGetAnimeEntry } from "@/api/hooks/anime_entries.hooks"
import { useDebridCancelStream, useDebridGetTorrentFilePreviews } from "@/api/hooks/debrid.hooks"
import { useAnimeListTorrentProviderExtensions } from "@/api/hooks/extensions.hooks"
import { useSearchTorrent } from "@/api/hooks/torrent_search.hooks"
import { useServerUrl } from "@/atoms/server.atoms"
import { useAtomValue } from "jotai/react"
import * as React from "react"
import type { ReleaseCheckRequests, StreamStartPorts } from "../application/ports.ts"
import type { DebridStartVariables } from "../domain/stream-types.ts"

/**
 * The release check's requests, sent with the server URL as before
 * (`buildSeaQuery`, muted errors, the long timeout for a search).
 */
function useReleaseCheckRequests(): ReleaseCheckRequests | null {
    const serverUrl = useServerUrl()
    return React.useMemo(() => {
        if (!serverUrl) return null
        return {
            getAutoSelectProfile: () => buildSeaQuery<Anime_AutoSelectProfile>({
                serverUrl,
                endpoint: API_ENDPOINTS.TORRENT_SEARCH.GetAutoSelectProfile.endpoint,
                method: "GET",
                muteError: true,
            }),
            searchTorrents: variables => buildSeaQuery<Torrent_SearchData, SearchTorrent_Variables>({
                serverUrl,
                endpoint: API_ENDPOINTS.TORRENT_SEARCH.SearchTorrent.endpoint,
                method: "POST",
                data: variables,
                muteError: true,
                timeoutMs: LONG_REQUEST_TIMEOUT_MS,
            }),
        }
    }, [serverUrl])
}

/**
 * Starts a debrid stream, with the feature's own variables (Garceslab Anime, #100: the TV's
 * capability profile and the "browser" playback type, which the generated types don't have yet).
 */
function useDebridStartStream() {
    return useServerMutation<boolean, DebridStartVariables>({
        endpoint: API_ENDPOINTS.DEBRID.DebridStartStream.endpoint,
        method: API_ENDPOINTS.DEBRID.DebridStartStream.methods[0],
        mutationKey: [API_ENDPOINTS.DEBRID.DebridStartStream.key],
        timeoutMs: LONG_REQUEST_TIMEOUT_MS,
    })
}

/**
 * The stream start's ports that talk to the server, implemented with the
 * server's own hooks and requests, unchanged.
 * src/composition/providers/stream-start-provider.tsx adds the player's
 * kept stream and puts this fixed object in the feature's context.
 */
export const streamStartApi: Omit<StreamStartPorts, "useOpenKeptStream"> = {
    useLiveConnected: () => useAtomValue(websocketConnectedAtom),
    isLiveConnectionRefused: isWebsocketRefusedForOrigin,
    liveConnectionNeedsPasswordMessage: WEBSOCKET_NEEDS_PASSWORD_MESSAGE,
    useAnimeEntry: useGetAnimeEntry,
    useEpisodeCollection: useGetAnimeEpisodeCollection,
    useTorrentProviders: useAnimeListTorrentProviderExtensions,
    useTorrentSearch: useSearchTorrent,
    useDebridFilePreviews: useDebridGetTorrentFilePreviews,
    useDebridStartStream,
    useDebridCancelStream,
    useReleaseCheckRequests,
    clientId: () => getClientIdentity().clientId,
}
