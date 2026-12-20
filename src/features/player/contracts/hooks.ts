// The player's hooks and preferences other code may use (re-exported by ../index.ts).
export {
    useCleanupPlaybackSession,
    useOpenKeptStream,
    useStartOnlineStreamPlayback,
} from "../application/playback-session"
export { useCompletionSaveService } from "../application/use-completion-save-service"
export { type EpisodeCompletionState, useContinuitySync } from "../application/use-continuity-sync"
export { useEpisodePositions, useEpisodePositionsByMedia } from "../application/use-episode-positions"
export { usePlayerEventListener } from "../application/use-player-events"
export {
    getPlayerPreferences,
    isProfileSubtitleDefaultChecked,
    markProfileSubtitleDefaultChecked,
    type PlayerPreferences,
    setPlayerPreferences,
    subscribePlayerPreferences,
    usePlayerPreferences,
} from "../application/player-preferences"
