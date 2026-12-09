import type { EpisodeTagsResponse } from "../domain/episode-tags.ts"

/**
 * What episode tags need from outside the feature, as plain values and
 * functions (no React Query). src/composition/providers/ puts the server's
 * implementation (infrastructure/) in the feature's context
 * (ports-context.ts); a test puts a fake one.
 */
export type EpisodeTagsPorts = {
    /**
     * The server the tags come from: part of the cache key, so another
     * server's tags aren't reused. Nothing is asked while it is empty.
     */
    serverUrl: string | null | undefined
    /** The anime's tags from the server; undefined when there is no answer. */
    fetchEpisodeTags(mediaId: number, signal?: AbortSignal): Promise<EpisodeTagsResponse | undefined>
}
