import { canRetryServerError, serverErrorCode, serverErrorDetails, serverErrorText } from "@/shared/utils/server-errors"

/**
 * What the file chooser shows when it has no files to list (server #151, TV #19): the server
 * answers why with a machine code (docs/features/file-chooser-errors.md in the server
 * repository). Kept free of React Native so it can be unit tested.
 *
 * - `empty`: the server answered `[]`: no video file (or, on a server from before #151, the files
 *   aren't known yet), so the text stays neutral.
 * - `pending`: the file list couldn't be read in time (FILE_LIST_PENDING). The release isn't
 *   ready, but when `canStartWithoutFile` is true it can still play: the server picks the
 *   episode's file once the files are known (auto-select, or a start without a file).
 * - `error`: any other failure, with the server's text; Retry only when `retryable`.
 */
export type FileChooserProblem =
    | { kind: "empty"; message: string }
    | { kind: "pending"; message: string; canStartWithoutFile: boolean; retryable: boolean }
    | { kind: "error"; message: string; retryable: boolean }

/**
 * An empty list. A server from before #151 also answers `[]` when the files aren't known yet
 * (instead of FILE_LIST_PENDING), so the text doesn't claim the release has none for good.
 */
export const NO_VIDEO_FILES_MESSAGE = "No video files found in this release yet."
export const FILE_LIST_PENDING_FALLBACK = "This release's file list isn't ready yet."
export const FILE_LIST_ERROR_FALLBACK = "The server couldn't list this release's files."

/** Null while loading or when there are files to show. */
export function fileChooserProblem(input: {
    isLoading: boolean
    previews: readonly unknown[] | null | undefined
    error: unknown
}): FileChooserProblem | null {
    if (input.isLoading) return null
    if (input.error) {
        const retryable = canRetryServerError(input.error)
        if (serverErrorCode(input.error) === "FILE_LIST_PENDING") {
            return {
                kind: "pending",
                message: serverErrorText(input.error, FILE_LIST_PENDING_FALLBACK),
                canStartWithoutFile: serverErrorDetails(input.error).canStartWithoutFile === true,
                retryable,
            }
        }
        return { kind: "error", message: serverErrorText(input.error, FILE_LIST_ERROR_FALLBACK), retryable }
    }
    if (Array.isArray(input.previews) && input.previews.length > 0) return null
    return { kind: "empty", message: NO_VIDEO_FILES_MESSAGE }
}

/**
 * The file chooser's Retry button: hidden when the server says another try can't work (or there
 * is nothing to retry), and busy with a spinner while the list is being asked for again, so
 * repeated presses don't send more requests or look like nothing happened.
 */
export type FileChooserRetry = "hidden" | "ready" | "retrying"

export function fileChooserRetry(problem: FileChooserProblem, refetching: boolean): FileChooserRetry {
    if (problem.kind === "empty" || !problem.retryable) return "hidden"
    return refetching ? "retrying" : "ready"
}

/**
 * How the Retry button looks while it is shown. It is never disabled: on webOS, disabling the
 * focused button can drop the TV's focus and strand the remote's arrows. While it asks again it
 * stays focusable, says "Retrying…", is marked busy (aria-busy) and ignores presses
 * (fileChooserRetryPress).
 */
export function fileChooserRetryButton(retry: Exclude<FileChooserRetry, "hidden">): { label: string; busy: boolean } {
    return retry === "retrying" ? { label: "Retrying...", busy: true } : { label: "Retry", busy: false }
}

/** A press on the Retry button: asks again only when it isn't already asking. */
export function fileChooserRetryPress(retry: FileChooserRetry, onRetry: (() => void) | undefined): void {
    if (retry === "ready") onRetry?.()
}
