import type { TranslationJobRow } from "../domain/translated-track-slot.ts"
import type { TranslationLines, TranslationStatus } from "../domain/translation-track.ts"

/**
 * What the translated subtitle track needs from the server: the job's lines
 * and state, telling it where the player is, and the job's websocket events.
 * infrastructure/subtitle-translation-api.ts implements it;
 * src/composition/providers/subtitle-translation-provider.tsx plugs it in.
 */
export type SubtitleTranslationPorts = {
    /** GET /api/v1/subtranslate/jobs/:id/lines?since=&gap= (throws with `status` on an HTTP error). */
    fetchLines(jobId: string, since: number, gap: "source" | "none"): Promise<TranslationLines | undefined>
    /** GET /api/v1/subtranslate/jobs?mediaId= (an anime's jobs, to check a job is this episode's). */
    fetchJobs(mediaId: number): Promise<TranslationJobRow[] | undefined>
    /** GET /api/v1/subtranslate/jobs/:id. */
    fetchStatus(jobId: string): Promise<TranslationStatus | undefined>
    /** POST /api/v1/subtranslate/jobs/:id/position. */
    sendPosition(jobId: string, positionSec: number, paused: boolean): Promise<unknown>
    /** The last announcement of a relayed or converted stream's translation (it may come before the player). */
    lastAnnouncement(): unknown
    /** Calls `listener` with each websocket message (type and payload); returns the unsubscribe. */
    subscribeEvents(listener: (type: string, payload: unknown) => void): () => void
}
