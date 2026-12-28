import React from "react"
import { getClientIdentity } from "@/api/client/client-identity"
import { useUpdateAnimeEntryProgress } from "@/api/hooks/anime_entries.hooks"
import { subscribeWsMessage } from "@/api/components/websocket-hub"
import { useGetContinuityWatchHistory, useUpdateContinuityWatchHistoryItem } from "@/api/hooks/continuity.hooks"
import { usePlaybackCancelManualTracking, usePlaybackStartManualTracking } from "@/api/hooks/playback_manager.hooks"
import { AppState } from "react-native"
import type { PlayerPorts } from "../application/ports"
import { useEpisodeProgressBatchQuery, useEpisodeProgressQuery, usePrefetchEpisodePositionsForStart, useRefreshEpisodePositionsAfterPlayer } from "./episode-progress-api"
import { flushCompletionSaves, getCompletionSaveQueue, saveEpisodeCompletion, useCompletionSaveService } from "./completion-save"
import { type SessionPreferences, setSessionPreferences, usePlayerEventListener } from "./session"

/**
 * The player's ports that talk to the server (and to React Native's app
 * state). src/composition/providers/player-provider.tsx makes them once, with
 * what the server events read from the player's preferences, and puts them in
 * the feature's context (a fixed object, so the player always calls the same
 * hooks). The hooks are the server's own, unchanged: `mutate` is what the
 * player called before.
 */
export function createPlayerApi(preferences: SessionPreferences): Omit<PlayerPorts, "saveEpisodeProgress"> {
    setSessionPreferences(preferences)
    return {
        useServerEvents: () => {
            usePlayerEventListener()
            useRefreshEpisodePositionsAfterPlayer()
            usePrefetchEpisodePositionsForStart()
        },
        subscribeServerMessages: subscribeWsMessage,
        useWatchHistory: useGetContinuityWatchHistory,
        useEpisodeProgress: useEpisodeProgressQuery,
        useEpisodeProgressByMedia: useEpisodeProgressBatchQuery,
        useSaveWatchHistory: () => useUpdateContinuityWatchHistoryItem().mutate,
        useSaveEpisodeProgress: (mediaId, episodeNumber) => useUpdateAnimeEntryProgress(mediaId, episodeNumber, false).mutate,
        useStartViewerSession: () => usePlaybackStartManualTracking().mutate,
        useEndViewerSession: () => {
            const { mutateAsync } = usePlaybackCancelManualTracking({})
            return React.useCallback((variables: Parameters<typeof mutateAsync>[0]) => mutateAsync(variables).catch(() => undefined), [mutateAsync])
        },
        clientId: () => getClientIdentity().clientId,
        subscribeAppState: listener => {
            const sub = AppState.addEventListener("change", listener)
            return () => sub.remove()
        },
        saveEpisodeCompletion,
        flushCompletionSaves,
        getCompletionSaveQueue,
        useCompletionSaveService,
    }
}
