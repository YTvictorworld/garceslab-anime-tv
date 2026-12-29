// What other code may use from direct play (re-exported by ../index.ts): the
// retry and failure rules, the start-up timing, the diagnostics, the MKV
// reader and direct play's readers (the session and the webOS relay use them). Pure
// TypeScript with .ts extensions, so node --test can load it directly.
export {
    describeRanges,
    directPlayDiagnostics,
    summarizeDiagnostics,
} from "../domain/direct-play-diagnostics.ts"
export {
    directPlayFailureAction,
    type DirectPlayFailureKind,
    directPlayFlags,
    directRetriesSoFar,
    isRetryableDirectFailure,
    mediaErrorCause,
    readFailureCause,
    RELAY_NOTICE,
    VIEWER_SESSION_ENDED_EVENT,
    type ViewerSessionEnded,
    viewerSessionEndedAction,
} from "../domain/direct-play-policy.ts"
export {
    createStartupTiming,
    type FirstSubtitlesTiming,
    markStartup,
    startupLogLine,
    type StartupMark,
    startupSettled,
} from "../domain/direct-play-startup.ts"
export {
    OCR_EVENT,
    type OcrEvent,
    OcrTrackSet,
    parseSrtLines,
    withOcrTracks,
} from "../domain/ocr-tracks.ts"
export {
    afterConvertedStreamFailed,
    nativeHlsFailureWantsHlsJs,
    afterServerStreamFailed,
    fileAudioTracksFor,
    renditionForTrack,
    convertedStreamRequest,
    FORCED_CONVERSION,
    type ConversionAudioTrack,
    conversionAudioTracks,
    type ConversionSessionAnswer,
    isSessionEnded,
    playUrlAfterAudioChange,
    probeStillValid,
    statusServerConversion,
    CONVERSION_KEEPALIVE_MS,
    conversionNotice,
    type DebridStartPlayback,
    isHlsWatch,
    relayPlaybackType,
    serverConversionReasons,
    tvClientProfile,
    type TVClientProfile,
    tvPlaysAudio,
} from "../domain/server-conversion.ts"
export { isWebOSSimulator, isWebOSSimulatorDevice, simulatorClientProfile, simulatorStartPlayback } from "../domain/simulator.ts"
export { createDirectPlayReaders } from "../domain/direct-play-readers.ts"
export type { DirectPlaySource } from "../domain/direct-play-source.ts"
export {
    isFontAttachment,
    isTextSubtitle,
    MkvError,
    type MkvIndex,
    type RangeReader,
    readAttachedFiles,
    readMkvIndex,
    toMkvMetadata,
} from "../domain/mkv/mkv-demux.ts"
export type { MkvMetadata, StreamedSubtitleLine } from "../domain/mkv/mkv-types.ts"
export {
    base64ToBytes,
    createFetchRangeReader,
    isFatalRangeError,
    parseRetryAfter,
    RangeFetchError,
    type ReaderEvent,
    totalFromContentRange,
} from "../domain/mkv/range-reader.ts"
export { createSubtitleExtractor, type SubtitleExtractor, type WindowReadResult } from "../domain/mkv/subtitle-extractor.ts"
