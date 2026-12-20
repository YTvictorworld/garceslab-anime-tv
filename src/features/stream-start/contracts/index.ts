// What other code may use from the stream start (re-exported by ../index.ts). Pure TypeScript
// with .ts extensions, so pure modules tested with node --test can load it directly.
export {
    FILE_LIST_ERROR_FALLBACK,
    FILE_LIST_PENDING_FALLBACK,
    type FileChooserProblem,
    fileChooserProblem,
    NO_VIDEO_FILES_MESSAGE,
} from "../domain/file-chooser-state.ts"
export {
    cancelMayClear,
    createStreamStartRegistry,
    recordStartFailure,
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
