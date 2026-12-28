import type { MobilePlaybackSource } from "@/lib/player/types"
import type { CompletionSaveQueue, CompletionSaveRequest, CompletionSaveScope } from "../domain/completion-save-queue.ts"
import type { EpisodeProgress, EpisodeProgressByMedia, WatchHistory } from "../domain/resume-position.ts"

/** A message the server sent over the WebSocket. */
export type ServerMessage = { type: string; payload?: unknown }

/** Where the episode is, for the server's watch history ("continue watching"). */
export type WatchHistoryUpdate = {
    currentTime: number
    duration: number
    mediaId: number
    episodeNumber: number
    filepath?: string
    kind: MobilePlaybackSource["continuityKind"]
}

/** The episode to mark as watched in the list (sent at once while offline: the offline queue takes it). */
export type EpisodeProgressUpdate = {
    mediaId: number
    malId?: number
    episodeNumber: number
    totalEpisodes: number
}

/** The server's viewer session of the episode playing (one per TV). */
export type ViewerSession = { mediaId: number; episodeNumber: number }

/**
 * What the player needs from outside the feature.
 * src/composition/providers/player-provider.tsx puts the app's implementation
 * in the feature's context (ports-context.ts).
 *
 * Its members are hooks: the player's server wiring (events over the
 * WebSocket, the server's queries and mutations) runs inside React, the same
 * as before it moved into the feature. The implementation is a fixed object,
 * so a component always calls the same hooks in the same order.
 */
export type PlayerPorts = {
    /**
     * Listens to the server's playback and stream events over the WebSocket
     * and opens the player (mounted once, by the signed-in layout).
     */
    useServerEvents(): void
    /** Calls `listener` with each message the server sends over the WebSocket; returns the unsubscribe. */
    subscribeServerMessages(listener: (message: ServerMessage) => void): () => void
    /** The watch history (where each series was left), for resuming. */
    useWatchHistory(): { data?: WatchHistory | undefined }
    /**
     * The saved position of each episode of one anime. Data: the list, or
     * null when the server is older and has no per-episode positions.
     */
    useEpisodeProgress(mediaId: number | null | undefined): { data?: EpisodeProgress[] | null | undefined; isLoading?: boolean }
    /** The same for several anime (Continue watching), by anime id; null on an older server. */
    useEpisodeProgressByMedia(mediaIds: readonly number[]): { data?: EpisodeProgressByMedia | null | undefined }
    /** Saves where the episode is (the watch history). */
    useSaveWatchHistory(): (variables: { options: WatchHistoryUpdate }) => void
    /** Marks the episode watched in the list, without a toast (the offline path). */
    useSaveEpisodeProgress(mediaId: number | undefined, episodeNumber: number): (variables: EpisodeProgressUpdate) => void
    /** Starts the server's viewer session for the episode (manual tracking). */
    useStartViewerSession(): (variables: ViewerSession & { clientId: string }) => void
    /** Ends it; settles when the server answered (never rejects). */
    useEndViewerSession(): (variables: ViewerSession) => Promise<unknown>
    /** This TV's client id, which the server's viewer sessions use. */
    clientId(): string
    /** Calls `listener` with the app's state ("active", "background", "inactive") when it changes; returns the unsubscribe. */
    subscribeAppState(listener: (state: string) => void): () => void
    /** Queues the "watched" save for the current server and profile; null without a server. */
    saveEpisodeCompletion(request: Omit<CompletionSaveRequest, keyof CompletionSaveScope>): string | null
    /** Sends the queued saves now. */
    flushCompletionSaves(reason: string): void
    /** The app's queue of "watched" saves (retried until the server confirms them). */
    getCompletionSaveQueue(): CompletionSaveQueue
    /** Mounted once: sends the saves left from earlier, on start, on reconnection and when a profile is selected. */
    useCompletionSaveService(): void
    /**
     * The anime page's episode actions save a list progress (the player's eye
     * uses the same save): resolves false when it failed (the error is shown
     * already), so the eye can roll back.
     */
    saveEpisodeProgress(mediaId: number, totalEpisodes: number | null | undefined, progress: number, note: string | null): Promise<boolean>
}
