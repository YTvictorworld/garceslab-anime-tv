/**
 * Garceslab Anime: the server's structured errors (server issue #14, migration in TV #19): an
 * error answer can carry, besides its text in "error", a machine code ("errorCode"), whether
 * asking again can work ("retryable") and an object of "details". Older answers only start their
 * text with the code ("LANES_FULL: …"); both are read here.
 *
 * Kept free of React Native so it can be unit tested (tests/server-errors.test.ts).
 */

export type StructuredErrorFields = {
    errorCode?: string
    retryable?: boolean
    details?: Record<string, unknown>
}

/** The structured fields of an error answer's body; missing or malformed ones are left out. */
export function readStructuredErrorFields(body: unknown): StructuredErrorFields {
    if (typeof body !== "object" || body === null) return {}
    const { errorCode, retryable, details } = body as Record<string, unknown>
    const fields: StructuredErrorFields = {}
    if (typeof errorCode === "string" && errorCode !== "") fields.errorCode = errorCode
    if (typeof retryable === "boolean") fields.retryable = retryable
    if (typeof details === "object" && details !== null && !Array.isArray(details)) fields.details = details as Record<string, unknown>
    return fields
}

type ErrorLike = { error?: unknown; message?: unknown; errorCode?: unknown; retryable?: unknown; details?: unknown }

function errorText(error: unknown): string {
    if (typeof error === "string") return error
    if (typeof error !== "object" || error === null) return ""
    const { error: text, message } = error as ErrorLike
    if (typeof text === "string") return text
    if (typeof message === "string") return message
    return ""
}

/**
 * The machine code of an error: its "errorCode" field, else the code its text starts with
 * ("STREAM_START_SUPERSEDED: …" → "STREAM_START_SUPERSEDED"), else "".
 */
export function serverErrorCode(error: unknown): string {
    if (typeof error === "object" && error !== null) {
        const code = (error as ErrorLike).errorCode
        if (typeof code === "string" && code !== "") return code
    }
    const match = /^([A-Z][A-Z0-9_]+)(?::|$)/.exec(errorText(error).trim())
    return match ? match[1] : ""
}

/** The server's "retryable" for this error, or undefined when it didn't say (an older answer). */
export function serverErrorRetryable(error: unknown): boolean | undefined {
    if (typeof error !== "object" || error === null) return undefined
    const retryable = (error as ErrorLike).retryable
    return typeof retryable === "boolean" ? retryable : undefined
}

/** Whether to offer or run another try: never when the server said retryable: false. */
export function canRetryServerError(error: unknown): boolean {
    return serverErrorRetryable(error) !== false
}

/** The error's details object, or {}. */
export function serverErrorDetails(error: unknown): Record<string, unknown> {
    if (typeof error !== "object" || error === null) return {}
    const details = (error as ErrorLike).details
    return typeof details === "object" && details !== null && !Array.isArray(details) ? details as Record<string, unknown> : {}
}

/**
 * Answers to a stream start that are not failures the viewer needs to see: a newer start on this
 * device replaced it (server PR #260), or the device's viewing session ended while it waited
 * (server PR #264). TV #120.
 */
export const QUIET_START_ERROR_CODES: readonly string[] = ["STREAM_START_SUPERSEDED", "STREAM_START_SESSION_ENDED"]

export function isQuietStartError(error: unknown): boolean {
    return QUIET_START_ERROR_CODES.includes(serverErrorCode(error))
}

// The owner's rule: the viewer never sees which debrid service the server uses. The server
// already filters its texts; this is the TV's own safety net for older servers and other paths.
const PROVIDER_NAMES = /\b(?:TorBox|Real[- ]?Debrid|All[- ]?Debrid|Premiumize(?:\.me)?|Debrid[- ]?Link|Offcloud)\b/gi

/** The text with any debrid service's name replaced by "the debrid service". */
export function withoutProviderNames(text: string): string {
    return text
        .replace(PROVIDER_NAMES, "the debrid service")
        .replace(/(^|[.!?]\s+)the debrid service/g, (_, start: string) => `${start}The debrid service`)
}

/** The server's text for an error, without a leading code or a debrid service's name. */
export function serverErrorText(error: unknown, fallback: string): string {
    const text = errorText(error).trim().replace(/^[A-Z][A-Z0-9_]+:\s*/, "")
    return withoutProviderNames(text || fallback)
}

/** What the TV says when the search service limits how many searches it takes. */
export const SEARCH_RATE_LIMITED_MESSAGE = "Too many searches right now. Wait a minute and try again."
/** What the TV says for a start failure whose text is no sentence for people (an internal dump). */
export const GENERIC_START_ERROR_MESSAGE = "Something went wrong starting this episode. Try again."

/**
 * The search service refused because of too many searches: the server's code
 * SEARCH_RATE_LIMITED, or an older server's raw text with the service's
 * RATE_LIMIT_EXCEEDED or a "status:429".
 */
export function isSearchRateLimited(error: unknown): boolean {
    if (serverErrorCode(error) === "SEARCH_RATE_LIMITED") return true
    return /RATE_LIMIT_EXCEEDED|\bstatus:\s*429\b/.test(errorText(error))
}

/**
 * Whether a server text is an internal dump rather than a sentence (an older
 * server passed a search extension's rejected promise through: "promise
 * rejected: map[code:... status:429]", a Go map, a panic).
 */
export function isRawErrorDump(text: string): boolean {
    return /promise rejected:|\bmap\[|\bpanic:|\bgoroutine \d/i.test(text)
}

/**
 * The text to show for a failed stream start: the rate limit in plain words,
 * a generic sentence instead of an internal dump (the caller logs the raw
 * error), else the server's text as serverErrorText gives it.
 */
export function startErrorText(error: unknown, fallback: string): string {
    if (isSearchRateLimited(error)) return SEARCH_RATE_LIMITED_MESSAGE
    const text = serverErrorText(error, fallback)
    return isRawErrorDump(text) ? GENERIC_START_ERROR_MESSAGE : text
}
