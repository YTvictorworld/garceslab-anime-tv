import { Platform } from "react-native"
import { type DebridStartPlayback, directPlayFlags, relayPlaybackType } from "@/features/direct-play"

/**
 * Direct play of debrid streams (phase 2): a debrid stream asks the server
 * for the debrid link only (the "externalPlayerLink" playback type) and the
 * TV's <video> plays that link itself; subtitles are read from the MKV on
 * the TV (direct-play-session.ts). The server keeps a viewer session for the
 * TV (up to 3 at a time) and gets progress per profile through manual
 * tracking and continuity. Torrent streams, library files and online
 * streams are unchanged.
 *
 * On by default on webOS; `EXPO_PUBLIC_DIRECT_PLAY=0` builds turn it off.
 * The side-by-side test build (`WEBOS_APP_ID=app.garceslab.anime.directtest
 * npm run build:webos`, or EXPO_PUBLIC_DIRECT_PLAY_TEST=1) keeps the
 * spike's loud failure dialog; the normal build falls back to the server
 * quietly (direct-play-policy.ts).
 */
const flags = directPlayFlags({
    platform: Platform.OS,
    directPlay: process.env.EXPO_PUBLIC_DIRECT_PLAY,
    directPlayTest: process.env.EXPO_PUBLIC_DIRECT_PLAY_TEST,
    appId: process.env.EXPO_PUBLIC_WEBOS_APP_ID,
})

/** Debrid streams play the link on the TV. */
export const DIRECT_PLAY = flags.enabled
/** The side-by-side test build: loud failures with the diagnostics. */
export const DIRECT_PLAY_LOUD = flags.loud

export {
    clearDirectRetry,
    type DebridStartRecord,
    directRetrySelection,
    type DirectRetryRequest,
    lastDebridStartFor,
    rememberDebridStart,
    rememberResolvedDebridRelease,
    requestDirectRetry,
    takeDirectRetry,
} from "./direct-play-starts"

let relayNext: "nativeplayer" | "browser" | null = null
let relayAudioTrack: number | undefined
let relayForce = false
/** The audio track in the profile's language of the episode direct play read last ("mediaId:episode"). */
let startAudioTrack: { key: string; track: number } | null = null

/** Direct play read the file: the track a start through the server should ask for (null: the file's default). */
export function rememberStartAudioTrack(mediaId: number, episodeNumber: number, track: number | null) {
    startAudioTrack = track === null ? null : { key: `${mediaId}:${episodeNumber}`, track }
}

/** The audio track to ask the server for, for this episode (undefined: the file's default). */
export function startAudioTrackFor(mediaId: number, episodeNumber: number): number | undefined {
    return startAudioTrack?.key === `${mediaId}:${episodeNumber}` ? startAudioTrack.track : undefined
}

/**
 * The next debrid start goes through the server: its relay (the normal path), or, with
 * `serverConverts` (a server with the playback decision, #100), the server's decision, which
 * converts what the TV can't play and may still relay the original.
 */
export function requestRelayForNextStart(serverConverts = false, audioTrack?: number, forceConversion = false) {
    relayNext = relayPlaybackType(serverConverts)
    relayAudioTrack = serverConverts ? audioTrack : undefined
    relayForce = serverConverts && forceConversion
}

/** Whether the start through the server's decision must be converted (consumed with it). */
export function takeRelayForceConversion(): boolean {
    const force = relayForce
    relayForce = false
    return force
}

/** The audio track a start through the server's decision asks for (consumed with it). */
export function takeRelayAudioTrack(): number | undefined {
    const track = relayAudioTrack
    relayAudioTrack = undefined
    return track
}

/**
 * How this debrid start plays: the link on the TV (direct play), or through the server as asked
 * by a pending "via server" (consumed).
 */
export function takeDebridStartPlayback(): DebridStartPlayback {
    const relay = relayNext
    relayNext = null
    if (relay) return relay
    return DIRECT_PLAY ? "externalPlayerLink" : "nativeplayer"
}
