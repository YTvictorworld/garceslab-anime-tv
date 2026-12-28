// What other code may use from the player (re-exported by ../index.ts). Pure
// TypeScript with .ts extensions, so pure modules tested with node --test can
// load it directly (src/lib/player still has some of them).
export { chapterSegments } from "../domain/chapter-types.ts"
export {
    type CompletionSaveQueue,
    type CompletionSaveRequest,
    type CompletionSaveScope,
    createCompletionSaveQueue,
} from "../domain/completion-save-queue.ts"
export {
    classifyKeptStreamProbe,
    createKeptStreamStore,
    type KeptStream,
    type KeptStreamEnd,
    type KeptStreamProbe,
} from "../domain/kept-stream.ts"
export {
    autoCompletionDue,
    cardOkAction,
    completionLogReason,
    type CompletionMark,
    episodeListAction,
    isEpisodeWatched,
    MARK_PROMPT_DEFAULT_FOCUS,
    offerMarkOnNextEpisode,
    type PlaybackMarkState,
    playerEyeLabels,
    playerEyeProgress,
    playerEyeRollback,
    playerEyeStart,
    type PlayerEyeState,
    playerEyeToggle,
    playerEyeVisible,
    type UserWatchedChoice,
    watchedEyeLook,
    watchedEyeToggle,
} from "../domain/mark-watched.ts"
export { proxiedUrl } from "../domain/online-proxy.ts"
export { createPlayerPrefsSync, type ServerPlayerPrefs, type SharedPlayerPrefs, type TVPlayerPrefs } from "../domain/player-prefs-sync.ts"
export {
    DEFAULT_RESUME_RULE,
    type EpisodePositions,
    type EpisodeProgress,
    type EpisodeProgressByMedia,
    getSavedEpisodeMinutesLeft,
    getSavedEpisodePercent,
    getSavedEpisodePosition,
    getWatchHistoryResumePercent,
    getWatchHistoryResumePosition,
    type ResumeRule,
    type SavedEpisodePosition,
    WATCHED_RATIO,
    WEB_TV_RESUME_RULE,
    type WatchHistory,
    type WatchHistoryItem,
} from "../domain/resume-position.ts"
export {
    createScrubController,
    formatScrubOffset,
    type ScrubController,
    type ScrubSnapshot,
} from "../domain/scrub.ts"
export { describeTorrentStatus, type StreamTelemetry, type TorrentStatus } from "../domain/stream-telemetry.ts"
export {
    DEFAULT_SUBTITLE_LANGUAGES,
    migrateDeviceSubtitleDefault,
    SUBTITLE_DEFAULT_VERSION,
} from "../domain/subtitle-defaults.ts"
export {
    chooseSubtitleTrack,
    createAudioAutoSelect,
    createSubtitleAutoSelect,
    findFallbackTrack,
    findPreferredTrack,
    normalizeLanguage,
    type SubtitleSelectionPrefs,
} from "../domain/track-matching.ts"
export { type CountdownState, createUpNextCountdown } from "../domain/up-next-countdown.ts"
export {
    upNextAllowed,
    upNextCountdownSeconds,
    upNextNoteShown,
    upNextStage,
} from "../domain/up-next.ts"
