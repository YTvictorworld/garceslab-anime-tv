import { getClientIdentity } from "@/api/client/client-identity"
import { useUpdateAnimeEntryProgress } from "@/api/hooks/anime_entries.hooks"
import { useUpdateContinuityWatchHistoryItem } from "@/api/hooks/continuity.hooks"
import { usePlaybackCancelManualTracking, usePlaybackStartManualTracking } from "@/api/hooks/playback_manager.hooks"
import { AppState } from "react-native"
import type { PlayerPorts } from "../application/ports"
import { flushCompletionSaves, getCompletionSaveQueue, saveEpisodeCompletion, useCompletionSaveService } from "./completion-save"
import { usePlayerEventListener } from "./session"

/**
 * The player's ports that talk to the server (and to React Native's app
 * state). A fixed object, so the player always calls the same hooks;
 * src/composition/providers/player-provider.tsx puts it in the feature's
 * context. The hooks are the server's own, unchanged: `mutate` is what the
 * player called before.
 */
export const playerApi: PlayerPorts = {
    useServerEvents: usePlayerEventListener,
    useSaveWatchHistory: () => useUpdateContinuityWatchHistoryItem().mutate,
    useSaveEpisodeProgress: (mediaId, episodeNumber) => useUpdateAnimeEntryProgress(mediaId, episodeNumber, false).mutate,
    useStartViewerSession: () => usePlaybackStartManualTracking().mutate,
    useEndViewerSession: () => usePlaybackCancelManualTracking({}).mutate,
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
