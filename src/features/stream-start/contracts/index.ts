// What other code may use from the stream start (re-exported by ../index.ts). Pure TypeScript
// with .ts extensions, so pure modules tested with node --test can load it directly.
export {
    type AutoSelectPreference,
    type AutoSelectProfile,
    type AutoSelectProvider,
    type AutoSelectResults,
    type AutoSelectSearchData,
    type AutoSelectSearchVariables,
    choosePlayableRelease,
    defaultAutoSelectProfile,
    type PlayableReleaseChoice,
    type RankedTorrent,
    rankLikeAutoSelect,
    searchLikeAutoSelect,
} from "../domain/auto-select-ranking.ts"
export {
    FILE_LIST_ERROR_FALLBACK,
    FILE_LIST_PENDING_FALLBACK,
    type FileChooserProblem,
    fileChooserProblem,
    type FileChooserRetry,
    fileChooserRetry,
    fileChooserRetryButton,
    fileChooserRetryPress,
    NO_VIDEO_FILES_MESSAGE,
} from "../domain/file-chooser-state.ts"
export {
    cancelMayClear,
    createStreamStartRegistry,
    failureEventApplies,
    recordQuietStop,
    recordStartFailure,
    START_STOPPED_STATUS,
    takeQuietStop,
    shouldRetryAfterStartFailure,
    START_FAILURE_RECENT_MS,
    type StartAnswerAction,
    startAnswerAction,
    startBlockReason,
    type StartFailure,
    type StartPreconditions,
    type StreamStartRegistry,
    streamStarts,
    takeStartFailure,
} from "../domain/stream-start.ts"
export {
    STREAM_START_STEP_LABELS,
    type StreamStartStep,
    streamStartStep,
    streamStartStepLabel,
} from "../domain/stream-start-steps.ts"
export { releaseAudioProblem } from "../domain/release-audio.ts"
export {
    EPISODE_NOT_FOUND_TEXT,
    type EpisodeNotFoundCard,
    type EpisodeNotFoundState,
    episodeNotFoundCard,
    episodeNotFoundFailure,
    isEpisodeNotFoundError,
    isEpisodeSearchEmpty,
} from "../domain/episode-not-found.ts"
export type { DebridFilePreview, Release, ReleaseMedia, ReleaseNameInfo, TorrentFilePreview } from "../domain/release-types.ts"
export type {
    BatchEpisodeFiles,
    DebridCachedFile,
    DebridCancelVariables,
    DebridFilePreviewsVariables,
    DebridInstantAvailability,
    DebridStartVariables,
    StreamEntry,
    StreamEntryDownloadInfo,
    StreamEntryListData,
    StreamEpisode,
    StreamEpisodeCollection,
    StreamEpisodeMetadata,
    StreamMedia,
    StreamMediaFormat,
    StreamMediaStatus,
    StreamPlaybackType,
    StreamTorrent,
    TorrentProvider,
    TorrentProviderSearchFilter,
    TorrentSearchData,
    TorrentSearchVariables,
} from "../domain/stream-types.ts"
export {
    canDownloadMissingEpisodes,
    getFileSelectionValue,
    isSameTorrent,
    type MissingEpisodesEntry,
    type StreamFilePreview,
    type TorrentConfirmAction,
    torrentConfirmAction,
} from "../domain/torrent-stream-picker-utils.ts"

