// What other code may use from direct play (re-exported by ../index.ts): the
// retry and failure rules, the start-up timing and the diagnostics. Pure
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
