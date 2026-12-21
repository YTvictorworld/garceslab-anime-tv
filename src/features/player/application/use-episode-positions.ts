import type { EpisodePositions, EpisodeProgressByMedia } from "../domain/resume-position.ts"
import { usePlayerPorts } from "./ports-context.ts"

/**
 * The saved position of each episode of one anime, for resuming and the
 * episode cards' progress bars (pass it to the rules of
 * domain/resume-position.ts). undefined while asking, on an error, or when
 * the server is older: the rules then use the watch history, as before.
 */
export function useEpisodePositions(mediaId: number | null | undefined): EpisodePositions {
    return usePlayerPorts().useEpisodeProgress(mediaId).data ?? undefined
}

/**
 * The same, and whether they are still on their way (asked for the first
 * time, nothing to show yet): the player's resume waits briefly for them
 * (episodePositionsWaitMs in domain/resume-position.ts).
 */
export function useEpisodePositionsState(mediaId: number | null | undefined): { positions: EpisodePositions; loading: boolean } {
    const query = usePlayerPorts().useEpisodeProgress(mediaId)
    return { positions: query.data ?? undefined, loading: !!query.isLoading }
}

/** The same for several anime at once (the Continue watching row), by anime id. */
export function useEpisodePositionsByMedia(mediaIds: readonly number[]): EpisodeProgressByMedia | undefined {
    return usePlayerPorts().useEpisodeProgressByMedia(mediaIds).data ?? undefined
}
