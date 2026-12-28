import { buildSeaQuery } from "@/api/client/requests"
import { subscribeWsMessage } from "@/api/components/websocket-hub"
import type { SubtitleTranslationPorts } from "../application/ports.ts"
import type { TranslationJobRow } from "../domain/translated-track-slot.ts"
import { TRANSLATION_ANNOUNCEMENT_EVENT, type TranslationLines, type TranslationStatus } from "../domain/translation-track.ts"

const BASE = "/api/v1/subtranslate/jobs"
/** Short: the session retries on its own. */
const TIMEOUT_MS = 15_000

function jobPath(jobId: string, rest = "") {
    return `${BASE}/${encodeURIComponent(jobId)}${rest}`
}

/** The last announcement of a relayed or converted stream's translation, kept from app start. */
let lastAnnouncement: unknown = null
subscribeWsMessage((message) => {
    if (message.type === TRANSLATION_ANNOUNCEMENT_EVENT) lastAnnouncement = message.payload
})

/**
 * The translated track's ports, for the server at `serverUrl` (the routes of
 * the server's subtranslate module; every one needs the profile, which
 * buildSeaQuery sends, and names this TV by its client id header).
 */
export function createSubtitleTranslationApi(serverUrl: string | null | undefined): SubtitleTranslationPorts {
    return {
        fetchLines: (jobId, since, gap) => buildSeaQuery<TranslationLines>({
            serverUrl,
            endpoint: jobPath(jobId, "/lines"),
            method: "GET",
            params: { since, gap },
            muteError: true,
            timeoutMs: TIMEOUT_MS,
        }),
        fetchJobs: mediaId => buildSeaQuery<TranslationJobRow[]>({
            serverUrl,
            endpoint: BASE,
            method: "GET",
            params: { mediaId },
            muteError: true,
            timeoutMs: TIMEOUT_MS,
        }),
        fetchStatus: jobId => buildSeaQuery<TranslationStatus>({
            serverUrl,
            endpoint: jobPath(jobId),
            method: "GET",
            muteError: true,
            timeoutMs: TIMEOUT_MS,
        }),
        sendPosition: (jobId, positionSec, paused) => buildSeaQuery<boolean>({
            serverUrl,
            endpoint: jobPath(jobId, "/position"),
            method: "POST",
            data: { position: Math.max(0, positionSec), paused },
            muteError: true,
            timeoutMs: TIMEOUT_MS,
        }),
        lastAnnouncement: () => lastAnnouncement,
        subscribeEvents: listener => subscribeWsMessage(message => listener(message.type, message.payload)),
    }
}
