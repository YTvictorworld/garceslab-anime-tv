import type {
    Anime_Entry,
    ExtensionRepo_AnimeTorrentProviderExtensionItem,
    Status,
} from "@/api/generated/types"
import { logger } from "@/lib/utils/logger"
import * as React from "react"
import { Platform } from "react-native"
import {
    type AutoSelectProvider,
    choosePlayableRelease,
    defaultAutoSelectProfile,
    type PlayableReleaseChoice,
    rankLikeAutoSelect,
    type ReleaseCheckRequests,
    searchLikeAutoSelect,
    type StreamTorrent,
} from "@/features/stream-start"

const log = logger("playable-auto-release")

/** How long the TV looks at the releases itself before leaving the choice to the server as usual. */
const CHECK_TIMEOUT_MS = 25_000

type Params = {
    entry: Anime_Entry
    serverStatus: Status | null | undefined
    providerExtensions: ExtensionRepo_AnimeTorrentProviderExtensionItem[] | undefined
    /** The check's requests to the server (the stream start's port), null without a server URL. */
    requests: ReleaseCheckRequests | null
}

/**
 * webOS: before an auto-selected stream, runs the server's auto-select
 * ranking on the same search results. When the release it would pick has
 * audio LG TVs don't play in a video (FLAC) and a comparable release
 * without it exists, resolves that release; otherwise null, and the server
 * picks as usual. Its searches are cached on the server, so its own
 * auto-select doesn't search again.
 */
export function usePlayableAutoRelease(params: Params) {
    const requests = params.requests
    const latest = React.useRef(params)
    latest.current = params

    return React.useCallback(async (episodeNumber: number): Promise<PlayableReleaseChoice<StreamTorrent> | null> => {
        const { entry, serverStatus, providerExtensions } = latest.current
        const media = entry.media
        if (Platform.OS !== "web" || !requests || !media || !providerExtensions?.length) return null

        const check = async () => {
            const saved = await requests.getAutoSelectProfile().catch(() => undefined)
            // The server returns an empty profile (no dbId) when none was saved.
            const profile = saved?.dbId
                ? saved
                : defaultAutoSelectProfile(serverStatus?.debridSettings?.streamPreferredResolution)

            const byId = new Map(providerExtensions.map(extension => [extension.id, extension]))
            const defaultId = serverStatus?.settings?.library?.torrentProvider
            const ids = profile.providers?.length
                ? profile.providers.slice(0, 3)
                : [defaultId && byId.has(defaultId) ? defaultId : providerExtensions[0].id]
            const providers: AutoSelectProvider[] = ids.flatMap((id) => {
                const extension = byId.get(id)
                return extension ? [{ id, canSmartSearch: !!extension.settings?.canSmartSearch }] : []
            })
            if (providers.length === 0) return null

            const results = await searchLikeAutoSelect({
                search: variables => requests.searchTorrents(variables),
                providers,
                media,
                episodeNumber,
                profile,
            })
            const cached = results.cached
            const ranked = rankLikeAutoSelect(results.torrents, results.metadata, profile, cached)
            const choice = choosePlayableRelease(ranked, cached)
            log.info("Checked the release auto-select would pick", {
                episodeNumber,
                candidates: ranked.length,
                top: ranked[0]?.torrent.name,
                instead: choice?.torrent.name,
            })
            return choice
        }

        let timer: ReturnType<typeof setTimeout> | undefined
        const timeout = new Promise<null>((resolve) => {
            timer = setTimeout(() => {
                log.warning("Checking the releases took too long; leaving the choice to the server")
                resolve(null)
            }, CHECK_TIMEOUT_MS)
        })
        try {
            return await Promise.race([check(), timeout])
        } catch (error) {
            log.warning("Could not check the releases; leaving the choice to the server", error)
            return null
        } finally {
            clearTimeout(timer)
        }
    }, [requests])
}
