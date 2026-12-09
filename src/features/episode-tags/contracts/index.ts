// What other code may use from episode tags (re-exported by ../index.ts). Pure
// TypeScript with .ts extensions, so pure modules tested with node --test
// (src/lib/player/next-episode-availability.ts) can load it directly.
export {
    EPISODE_TAG_SPOKEN,
    episodeTagFor,
    episodeTagsRefetchInterval,
    visibleEpisodeTags,
    type EpisodeTagKind,
    type EpisodeTagMap,
    type EpisodeTagsResponse,
} from "../domain/episode-tags.ts"
export {
    describeEpisodeSkip,
    nextEpisodeLine,
    planNextEpisode,
    type NextEpisodePlan,
} from "../domain/next-episode.ts"
