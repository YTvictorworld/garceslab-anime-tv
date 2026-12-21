import { serverErrorCode } from "@/shared/utils/server-errors"

/**
 * Garceslab Anime: the friendly card shown when a stream start fails because no release of the
 * episode exists (auto-select found nothing), or when the release search for the episode comes
 * back empty. Other failures (sign-in, the service down, a cancelled or replaced start) keep their
 * own messages. Plain ASCII punctuation (webOS draws "…" mid-line), and never the service's name.
 *
 * Pure, so node --test can load it (tests/episode-not-found.test.ts).
 */

export const EPISODE_NOT_FOUND_TEXT = {
    title: "Sorry, we couldn't find this episode",
    body: "It isn't on our servers yet. Try again later or pick another episode.",
    /** What the episode card that started it says meanwhile. */
    short: "Couldn't find this episode",
} as const

/**
 * Codes a server may send for "no release of this episode". The server doesn't send one yet (it
 * answers 500 with a text); a code, when present, decides on its own.
 */
export const EPISODE_NOT_FOUND_ERROR_CODES: readonly string[] = ["NO_RELEASES_FOUND", "NO_TORRENTS_FOUND"]

/**
 * The server's texts for this case: auto-select's "no torrents found" (as is, "... with any
 * resolution", "..., please select manually"), wrapped as "Failed to select best torrent, ..." in
 * the stream state event or "debridstream: Failed to start stream: ..." in the HTTP answer.
 */
const NO_RELEASES_TEXT = /\bno torrents found\b/i

function errorText(error: unknown): string {
    if (typeof error === "string") return error
    if (typeof error !== "object" || error === null) return ""
    const { error: text, message } = error as { error?: unknown; message?: unknown }
    if (typeof text === "string") return text
    if (typeof message === "string") return message
    return ""
}

/** Whether a failed stream start (an HTTP error, an event's text, an Error) means "no release of this episode". */
export function isEpisodeNotFoundError(error: unknown): boolean {
    const code = serverErrorCode(error)
    if (code) return EPISODE_NOT_FOUND_ERROR_CODES.includes(code)
    return NO_RELEASES_TEXT.test(errorText(error))
}

/**
 * Whether the release list for an episode came back empty for good: the search answered (not
 * loading, no error) with no release, for the episode itself (a search typed by the viewer can
 * just be misspelt, so it keeps the list's own "No releases found" text).
 */
export function isEpisodeSearchEmpty(search: { answered: boolean; fetching: boolean; failed: boolean; count: number; typedQuery: string }): boolean {
    return search.answered && !search.fetching && !search.failed && search.count === 0 && search.typedQuery.trim() === ""
}

export type EpisodeNotFoundState = { open: boolean; id: number }

/**
 * The card's state, shared by everything that starts a stream (the episode cards, Continue
 * watching, the release list) and the one card mounted in the app layout. A start says how to run
 * it again (prepareRetry) before it asks the server; when it fails as "not found" the card opens
 * with that. A screen that runs its own start (an episode card) may put its own retry instead.
 */
export function createEpisodeNotFoundCard() {
    let state: EpisodeNotFoundState = { open: false, id: 0 }
    let nextRetry: (() => void) | null = null
    /** The start that sent its request and may open the card (prepareRetry), or null. */
    let armedStart: number | null = null
    let retry: (() => void) | null = null
    const listeners = new Set<() => void>()
    const emit = () => listeners.forEach(listener => listener())

    return {
        /** How to run start `startId` again, if it fails as "not found"; only that start may open the card. */
        prepareRetry(fn: (() => void) | null, startId: number | null = null) {
            nextRetry = fn
            armedStart = startId
        },
        /** A new press: nothing of the earlier start (its retry, its right to open the card) is kept. */
        forgetStart() {
            nextRetry = null
            armedStart = null
        },
        /**
         * Opens the card (once: the HTTP answer and the stream event of one failure both call it).
         * With `startId`, only when that start is the one prepared (an earlier start's late
         * failure, or one from before the new start's request, opens nothing).
         */
        show(retryFn?: () => void, startId?: number | null): boolean {
            if (startId !== undefined && (startId === null || startId !== armedStart)) return false
            if (state.open) {
                if (retryFn) retry = retryFn
                return false
            }
            retry = retryFn ?? nextRetry
            state = { open: true, id: state.id + 1 }
            emit()
            return true
        },
        /** While the card shows: "Try again" runs `fn` instead. */
        replaceRetry(fn: () => void) {
            if (state.open) retry = fn
        },
        canRetry: () => state.open && retry !== null,
        /** OK, Back. */
        close() {
            if (!state.open) return
            state = { open: false, id: state.id }
            retry = null
            emit()
        },
        /** "Try again": closes the card and runs the same start again. */
        tryAgain() {
            const fn = retry
            if (!state.open) return
            state = { open: false, id: state.id }
            retry = null
            emit()
            fn?.()
        },
        state: (): EpisodeNotFoundState => state,
        subscribe(listener: () => void): () => void {
            listeners.add(listener)
            return () => {
                listeners.delete(listener)
            }
        },
    }
}

export type EpisodeNotFoundCard = ReturnType<typeof createEpisodeNotFoundCard>

/** The app's one card. */
export const episodeNotFoundCard: EpisodeNotFoundCard = createEpisodeNotFoundCard()

/**
 * For a failed start: when it means "no release of this episode", opens the card (when
 * `showCard`, the TV) and answers the short text for the card that started it; else null, and
 * the caller keeps its own message.
 */
export function episodeNotFoundFailure(
    error: unknown,
    showCard: boolean,
    startId: number | null,
    card: EpisodeNotFoundCard = episodeNotFoundCard,
): string | null {
    if (!isEpisodeNotFoundError(error)) return null
    if (showCard) card.show(undefined, startId)
    return EPISODE_NOT_FOUND_TEXT.short
}
