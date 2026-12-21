import type { useServerStatus } from "@/atoms/server.atoms"
import type { KeptDirectStream } from "@/lib/player/kept-direct-stream"
import type { AutoSelectProfile, AutoSelectSearchData, AutoSelectSearchVariables } from "../domain/auto-select-ranking.ts"
import type { DebridFilePreview } from "../domain/release-types.ts"
import type {
    DebridCancelVariables,
    DebridFilePreviewsVariables,
    DebridStartVariables,
    StreamEntry,
    StreamEpisodeCollection,
    StreamMedia,
    StreamTorrent,
    TorrentProvider,
    TorrentSearchData,
    TorrentSearchVariables,
} from "../domain/stream-types.ts"

/** The server status the app keeps (the atom's value). */
export type AppServerStatus = ReturnType<typeof useServerStatus>

/** A server query, as the stream start reads it (React Query's result fits it). */
export type ServerQuery<T> = {
    data?: T | undefined
    isLoading: boolean
    isFetching: boolean
    error: unknown
    refetch(): Promise<unknown>
}

/** What a server request's answer calls back. */
export type ServerRequestCallbacks = {
    onSuccess?: () => void
    onError?: (error: unknown) => void
}

/** A server request the stream start sends (React Query's mutation result fits it). */
export type ServerRequest<V> = {
    mutate(variables: V, callbacks?: ServerRequestCallbacks): void
    isPending: boolean
}

/** The auto-select profile saved on the server; without `dbId` when none was saved. */
export type SavedAutoSelectProfile = AutoSelectProfile & { dbId?: number }

/** The requests the TV's release check sends itself (outside React Query), for the server it is connected to. */
export type ReleaseCheckRequests = {
    /** The saved auto-select profile; it doesn't show an error. */
    getAutoSelectProfile(): Promise<SavedAutoSelectProfile | undefined>
    /** One torrent search (the long request timeout); it doesn't show an error. */
    searchTorrents(variables: AutoSelectSearchVariables<StreamMedia>): Promise<AutoSelectSearchData<StreamTorrent> | undefined>
}

/**
 * What the stream start needs from outside the feature.
 * src/composition/providers/stream-start-provider.tsx puts the app's
 * implementation in the feature's context (ports-context.ts).
 *
 * Its members that wrap the server's React Query hooks are hooks themselves,
 * each calling exactly the hook the stream start called before it had a
 * port, with the same arguments: the queries, their keys and when they run
 * don't change. The implementation is a fixed object, so a component always
 * calls the same hooks in the same order.
 */
export type StreamStartPorts = {
    /** Whether the server's live connection (the WebSocket) is up. */
    useLiveConnected(): boolean
    /** Whether the server refuses this TV's live connection until it has a password. */
    isLiveConnectionRefused(status: AppServerStatus | null | undefined): boolean
    /** What the TV says when the server refuses its live connection for that reason. */
    liveConnectionNeedsPasswordMessage: string
    /** An anime's entry (Continue watching starts an episode without opening the show). */
    useAnimeEntry(mediaId: number): { data?: StreamEntry | undefined; isError: boolean }
    /** An anime's episodes, as the stream start lists them. */
    useEpisodeCollection(mediaId: number | null | undefined): ServerQuery<StreamEpisodeCollection>
    /** The torrent provider extensions installed on the server. */
    useTorrentProviders(): ServerQuery<TorrentProvider[]>
    /** A torrent search, run while `enabled`. */
    useTorrentSearch(variables: TorrentSearchVariables, enabled: boolean): ServerQuery<TorrentSearchData>
    /** The files of a release, from the debrid service, while `enabled`. */
    useDebridFilePreviews(variables: DebridFilePreviewsVariables, enabled: boolean): ServerQuery<DebridFilePreview[]>
    /** Starts a debrid stream. */
    useDebridStartStream(): ServerRequest<DebridStartVariables>
    /** Stops the debrid stream. */
    useDebridCancelStream(): ServerRequest<DebridCancelVariables>
    /** The release check's own requests, or null without a server URL. */
    useReleaseCheckRequests(): ReleaseCheckRequests | null
    /** This TV's client id, which the server's viewer sessions use. */
    clientId(): string
    /**
     * webOS: opens the player on the stream it left running for an episode
     * (the player's useOpenKeptStream, plugged in by the composition, so the
     * stream start doesn't import the player, whose screen imports it).
     */
    useOpenKeptStream(): (kept: KeptDirectStream) => void
}
