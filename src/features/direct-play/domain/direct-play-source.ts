/**
 * What direct play reads of the episode it plays: direct play's own type,
 * the fields of the player's playback source (src/lib/player/types.ts,
 * built from the server's types) that the session uses. The player's source
 * fits it as it is, so the same object is passed in (no copy: the session
 * keeps reading the latest one by its id, as before);
 * tests/direct-play-types.test.ts makes the typecheck check that it fits.
 */
export type DirectPlaySource = {
    /** The playback's id: one session per id. */
    id: string
    /** The debrid link the TV plays and reads the subtitles from. */
    url: string
    mediaId: number
    episodeNumber: number
    /** Only a direct-play source gets a session. */
    directPlay?: boolean
    /** The retry (1-3) this link is, after earlier direct links failed. */
    directRetryAttempt?: number
    /** When the server's link reached the app (epoch ms), for the startup timings. */
    linkReceivedAt?: number
}
