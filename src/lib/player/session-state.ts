import { API_ENDPOINTS } from "@/api/generated/endpoints"
import type {
    AL_AnimeCollection,
    AL_BaseAnime,
    Anime_Entry,
    Anime_EntryListData,
    Anime_Episode,
    Anime_LibraryCollection,
    DebridClient_StreamState,
    Torrentstream_TorrentStatus,
} from "@/api/generated/types"
import { useQueryClient } from "@tanstack/react-query"
import { atom } from "jotai"
import { useAtomValue } from "jotai/react"
import React from "react"
import type { AnimeEntryLaunchView, MobilePlaybackSource, PlayerNextEpisodeAction } from "./types"

/*
 * The playback and stream session state: what is playing, whether the player
 * is open, and how a torrent or debrid stream start is going. The player's
 * server events (src/features/player/infrastructure/session.ts) write it; the
 * player, the stream start (torrentstream) and the Profile tab read it. It
 * stays here, outside the player feature, because it is built from the
 * server's generated types and the stream start (refactor step T-09) owns
 * most of it.
 */

export const currentPlaybackSourceAtom = atom<MobilePlaybackSource | null>(null)

export function resolvePlaybackMetadataFromCache(
    queryClient: any,
    mediaId: number | undefined,
    episodeNumber: number | undefined,
    initial: {
        media?: AL_BaseAnime
        episode?: Anime_Episode
        entryListData?: Anime_EntryListData
    } = {},
) {
    let media = initial.media
    let episode = initial.episode
    let entryListData = initial.entryListData

    if (!mediaId || mediaId <= 0) {
        return { media, episode, entryListData }
    }

    const entryCache = queryClient.getQueryData([
        API_ENDPOINTS.ANIME_ENTRIES.GetAnimeEntry.key,
        String(mediaId),
    ]) as Anime_Entry | undefined

    if (entryCache) {
        if (!media) media = entryCache.media
        if (!entryListData) entryListData = entryCache.listData
        if (!episode && episodeNumber && episodeNumber > 0 && entryCache.episodes) {
            episode = entryCache.episodes.find(e => e.episodeNumber === episodeNumber)
        }
    }

    if (!media || !episode || !entryListData) {
        const allEntries = queryClient.getQueriesData({
            queryKey: [API_ENDPOINTS.ANIME_ENTRIES.GetAnimeEntry.key],
        }) as [unknown, Anime_Entry | undefined][]
        for (const [, data] of allEntries) {
            if (data?.mediaId === mediaId) {
                if (!media) media = data.media
                if (!entryListData) entryListData = data.listData
                if (!episode && episodeNumber && episodeNumber > 0 && data.episodes) {
                    episode = data.episodes.find(e => e.episodeNumber === episodeNumber)
                }
                break
            }
        }
    }

    if (!media || !entryListData) {
        const libCollection = queryClient.getQueryData([
            API_ENDPOINTS.ANIME_COLLECTION.GetLibraryCollection.key,
        ]) as Anime_LibraryCollection | undefined
        if (libCollection?.lists) {
            for (const list of libCollection.lists) {
                if (list.entries) {
                    const entry = list.entries.find(e => e.mediaId === mediaId)
                    if (entry) {
                        if (!media) media = entry.media
                        if (!entryListData) entryListData = entry.listData
                        break
                    }
                }
            }
        }
    }

    if (!media) {
        const animeCollection = queryClient.getQueryData([
            API_ENDPOINTS.ANILIST.GetAnimeCollection.key,
        ]) as AL_AnimeCollection | undefined
        if (animeCollection?.MediaListCollection?.lists) {
            for (const list of animeCollection.MediaListCollection.lists) {
                if (list.entries) {
                    const entry = list.entries.find(e => e.media?.id === mediaId)
                    if (entry?.media) {
                        media = entry.media
                        break
                    }
                }
            }
        }
    }

    return { media, episode, entryListData }
}

export function useActivePlaybackSource(): MobilePlaybackSource | null {
    const rawSource = useAtomValue(currentPlaybackSourceAtom)
    const queryClient = useQueryClient()

    return React.useMemo(() => {
        if (!rawSource) return null

        if (rawSource.media && rawSource.episode && rawSource.entryListData) {
            return rawSource
        }

        const hydrated = resolvePlaybackMetadataFromCache(
            queryClient,
            rawSource.mediaId,
            rawSource.episodeNumber,
            {
                media: rawSource.media,
                episode: rawSource.episode,
                entryListData: rawSource.entryListData,
            },
        )

        return {
            ...rawSource,
            media: hydrated.media,
            episode: hydrated.episode,
            entryListData: hydrated.entryListData,
        }
    }, [rawSource, queryClient])
}


export const playerOpenAtom = atom(false)

export const playerLoadingMessageAtom = atom<string | null>(null)

export const playerErrorAtom = atom<string | null>(null)

/**
 * Context stored when a torrent stream is initiated via external player link.
 * Lets us attach full media/episode metadata to the source.
 */
export type StreamSessionMode = "torrent" | "debrid"

export type TorrentStreamPendingInfo = {
    streamMode: StreamSessionMode
    mediaId: number
    episodeNumber: number
    media?: AL_BaseAnime
    episode?: Anime_Episode
    entryListData?: Anime_EntryListData
    entryView?: AnimeEntryLaunchView
    nextEpisodeAction?: PlayerNextEpisodeAction
}

export const torrentStreamPendingInfoAtom = atom<TorrentStreamPendingInfo | null>(null)
export const streamSessionModeAtom = atom<StreamSessionMode | null>(null)

export type ActiveStreamSessionStatus = "preparing" | "ready" | "playing"

export type ActiveStreamSession = {
    streamMode: StreamSessionMode
    mediaId: number | null
    episodeNumber: number | null
    title: string
    subtitle?: string
    status: ActiveStreamSessionStatus
    message?: string | null
    torrentName?: string | null
    isInferred?: boolean
    startedAt: number
    updatedAt: number
}

export const activeStreamSessionAtom = atom<ActiveStreamSession | null>(null)

/** True while the server is preparing the torrent stream (after start -> before URL is ready). */
export const torrentStreamIsPreparingAtom = atom(false)
/** The server's own loading step for a direct stream (web build), e.g. "Downloading metadata...". */
export const directStreamLoadingMessageAtom = atom<string | null>(null)
/**
 * Why the last stream start failed, as the server or the request said (webOS
 * start screen: the card that started it shows it). Null until one fails.
 */
export const streamStartErrorAtom = atom<string | null>(null)

export type TorrentStreamLoadingState =
    | "LOADING"
    | "SEARCHING_TORRENTS"
    | "CHECKING_TORRENT"
    | "ADDING_TORRENT"
    | "SELECTING_FILE"
    | "STARTING_SERVER"
    | "SENDING_STREAM_TO_MEDIA_PLAYER"

const TORRENT_STREAM_LOADING_STATES: TorrentStreamLoadingState[] = [
    "LOADING",
    "SEARCHING_TORRENTS",
    "CHECKING_TORRENT",
    "ADDING_TORRENT",
    "SELECTING_FILE",
    "STARTING_SERVER",
    "SENDING_STREAM_TO_MEDIA_PLAYER",
]

export const torrentStreamLoadingStateAtom = atom<TorrentStreamLoadingState | null>(null)
export const torrentStreamLoadingTorrentNameAtom = atom<string | null>(null)
export const torrentStreamStatusAtom = atom<Torrentstream_TorrentStatus | null>(null)
export const torrentStreamIsLoadedAtom = atom(false)
export const debridStreamStateAtom = atom<DebridClient_StreamState | null>(null)

export function isTorrentStreamLoadingState(value: string): value is TorrentStreamLoadingState {
    return TORRENT_STREAM_LOADING_STATES.includes(value as TorrentStreamLoadingState)
}

export function getTorrentStreamLoadingLabel(state: TorrentStreamLoadingState | null, torrentName?: string | null): string {
    switch (state) {
        case "SEARCHING_TORRENTS":
            return "Searching torrents..."
        case "CHECKING_TORRENT":
            return torrentName ? `Checking torrent ${torrentName}` : "Checking torrent..."
        case "ADDING_TORRENT":
            return torrentName ? `Adding torrent ${torrentName}` : "Adding torrent..."
        case "SELECTING_FILE":
            return "Selecting file..."
        case "STARTING_SERVER":
            return "Starting stream server..."
        case "SENDING_STREAM_TO_MEDIA_PLAYER":
            return "Sending stream to player..."
        case "LOADING":
        default:
            return "Preparing stream..."
    }
}
