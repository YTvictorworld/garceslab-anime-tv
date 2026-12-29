import type { WebPlaybackPlan } from "@/lib/player/types"
import type { DirectPlaySource } from "../domain/direct-play-source.ts"

/**
 * The parts of the webOS playback plan a direct-play session fills (the
 * web player's own plan type, src/lib/player/types.ts: the video player's
 * contract types, not the server's).
 */
export type DirectPlayPlan = Pick<WebPlaybackPlan,
    "externalSubtitles" | "streamedSubtitles" | "onMediaEvent" | "subtitleFontData" | "audioTracks" | "chapters" | "mediaInfoSummary" | "startHold" | "startPosition">

/** One direct-play session: its plan once the file's header is read, and how to end it. */
export type DirectPlaySession = { id: string; plan: DirectPlayPlan; dispose: () => void }

/**
 * The player's preferences the session reads when it starts: which subtitle
 * track the player will show (to read its first lines before play) and
 * whether it autoplays. The player's own preferences fit it.
 */
export type DirectPlayPlayerPreferences = {
    showSubtitles: boolean
    preferredSubtitleLanguages: string
    ignoredSubtitleLabels: string
    autoPlay: boolean
}

/**
 * What direct play needs from the player, filled by the composition
 * (src/composition/providers/direct-play-provider.tsx), so direct play never
 * imports the player (whose root, with the screen, imports direct play).
 */
export type DirectPlayDependencies = {
    /** The player's preferences right now (read once per session, when its plan is made). */
    getPlayerPreferences(): DirectPlayPlayerPreferences
    /** Garceslab Anime (#100): whether the server can decide how the TV plays a release and convert it (asked once per server). */
    serverConvertsForTV(): Promise<boolean>
    /** The audio track in the profile's preferred language, by the player's rules (its id), or null. */
    preferredAudioTrack(tracks: { id: number; language?: string; title?: string }[]): number | null
}

/**
 * What the player's webOS playback plan uses from direct play. The
 * implementation (infrastructure/direct-play-session.ts) is a fixed object
 * that src/composition/providers/direct-play-provider.tsx puts in the
 * feature's context (ports-context.ts).
 */
export type DirectPlayPorts = {
    /**
     * A hook: the direct-play plan for a `directPlay` source, or null while
     * its header is read (and for other sources). `startSec`: where play
     * starts, read when the session starts.
     */
    useDirectPlaySession(source: DirectPlaySource | null, startSec?: number): DirectPlaySession | null
    /**
     * For the player's error handler: a MediaError on direct play. `true`
     * (handled: the player starts the episode again through the server), or
     * the failure's text in the test build.
     */
    directPlayErrorMessage(error: { message: string; code?: number; position?: number }): true | string
}
