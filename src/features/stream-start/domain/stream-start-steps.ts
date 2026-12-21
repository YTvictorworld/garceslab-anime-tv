import { withoutProviderNames } from "@/shared/utils/server-errors"

/**
 * The step names the stream-start screens show (the TV start card, the player's loading
 * screen): plain, generic words instead of the server's technical texts ("Analyzing selected
 * torrent...", "Awaiting stream: 45%"), and never the debrid service's name. A text that isn't a
 * known step (the language wait, say) is shown as the server wrote it, without a service name,
 * and with three periods for its ellipsis glyph (webOS draws "…" mid-line with the app's font).
 *
 * Kept free of React Native so it can be unit tested (tests/stream-start-steps.test.ts).
 */

export type StreamStartStep = "searching" | "adding" | "downloading" | "preparing" | "starting"

export const STREAM_START_STEP_LABELS: Record<StreamStartStep, string> = {
    searching: "Searching for a release...",
    adding: "Adding the release...",
    downloading: "Downloading...",
    preparing: "Preparing...",
    starting: "Starting playback...",
}

/** The step a server or TV text describes, or null for a text that isn't a known step. */
export function streamStartStep(message: string | null | undefined, status?: string | null): StreamStartStep | null {
    const text = (message ?? "").toLowerCase()
    // Texts that already say more than a step name keep their own words: the language wait
    // ("Downloading the Spanish release… 40%", "Spanish release not ready, starting another
    // release…") and "Waiting for the release's files…".
    if (/not ready|waiting for|downloading the .+ release/.test(text)) return null
    if (/link sent|stream started|ready to stream|sending stream|starting playback/.test(text)) return "starting"
    if (/prepar|selecting file|choosing file|stream file/.test(text)) return "preparing"
    if (/analy[sz]|adding/.test(text)) return "adding"
    if (/select|search|finding|looking for/.test(text)) return "searching"
    if (/download|awaiting stream|\d+(?:\.\d+)?\s*%/.test(text)) return "downloading"
    if (/check|loading|metadata/.test(text)) return "preparing"
    if (status === "ready") return "starting"
    if (status === "started" || status === "downloading") return text ? null : "preparing"
    return null
}

function percentIn(message: string): number | null {
    const match = /(\d{1,3}(?:\.\d+)?)\s*%/.exec(message)
    if (!match) return null
    const value = Math.round(Number(match[1]))
    return value >= 0 && value <= 100 ? value : null
}

/** The text to show for a server (or TV) step message. */
export function streamStartStepLabel(message: string | null | undefined, status?: string | null): string {
    const text = (message ?? "").trim()
    const step = streamStartStep(text, status)
    if (!step) return text ? withoutProviderNames(text).replace(/\u2026/g, "...") : STREAM_START_STEP_LABELS.preparing
    if (step === "downloading") {
        const percent = percentIn(text)
        return percent === null ? STREAM_START_STEP_LABELS.downloading : `Downloading... ${percent}%`
    }
    return STREAM_START_STEP_LABELS[step]
}
