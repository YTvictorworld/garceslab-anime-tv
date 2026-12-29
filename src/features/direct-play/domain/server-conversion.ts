/**
 * Garceslab Anime: the TV's part of the server's video conversion (server
 * issue #100, PR 3 of docs/features/transcoder-implementation.md in the
 * server repository). The TV keeps playing the debrid link as it is and asks
 * the server to convert only by exception: a release whose video or audio
 * this TV can't play, or a file without a seek index. Then the server's
 * decision ladder chooses (it may still relay the original), and a converted
 * stream plays as HLS. Plain TypeScript, unit tested in
 * tests/server-conversion.test.ts.
 */

/** The TV's capability profile preset; the server replaces it with its own LG webOS table. */
export const TV_CLIENT_PRESET = "lg-webos"

/** What the TV sends with a debrid start (`clientProfile`): the preset and the TV's model, nothing else. */
export type TVClientProfile = { preset: typeof TV_CLIENT_PRESET; model?: string }

export function tvClientProfile(model?: string | null): TVClientProfile {
    const trimmed = model?.trim()
    return trimmed ? { preset: TV_CLIENT_PRESET, model: trimmed.slice(0, 64) } : { preset: TV_CLIENT_PRESET }
}

/**
 * The audio the server's LG webOS table says the TV plays, with the most
 * channels (server `LGWebOSProfile`): AAC 5.1, AC-3 5.1, E-AC-3 7.1, and
 * Opus, MP3 and FLAC in stereo. No DTS, no TrueHD.
 */
const TV_AUDIO_MAX_CHANNELS: Record<string, number> = {
    aac: 6,
    ac3: 6,
    eac3: 8,
    opus: 2,
    mp3: 2,
    flac: 2,
}

/** Whether the TV plays this audio as it is (codec as ffmpeg names it: "aac", "dts", "truehd"...). */
export function tvPlaysAudio(codec: string, channels?: number): boolean {
    const max = TV_AUDIO_MAX_CHANNELS[codec.toLowerCase()]
    if (max === undefined) return false
    return !channels || channels <= max
}

export type ConversionInputs = {
    /** What the TV's decoder can't take about the video ("10-bit H.264 (Hi10P)"). */
    videoProblems: readonly string[]
    /** The file's audio tracks (codec as ffmpeg names it, channel count when known). */
    audio: readonly { codec: string; channels?: number }[]
    /** The file has a seek index (Matroska Cues). */
    hasCues: boolean
    /**
     * The audio track in the profile's language (null: none matches). When the TV can't play it,
     * the server converts it, instead of the player falling back to another language.
     */
    preferredAudio?: { codec: string; channels?: number } | null
}

/** "FLAC 5.1", "DTS": how an audio track is named in a reason. */
function audioName(track: { codec: string; channels?: number }): string {
    const names: Record<string, string> = { dts: "DTS", truehd: "TrueHD", flac: "FLAC", opus: "Opus", aac: "AAC", ac3: "AC-3", eac3: "E-AC-3", mp3: "MP3" }
    const name = names[track.codec.toLowerCase()] ?? track.codec.toUpperCase()
    return track.channels && track.channels > 2 ? `${name} ${track.channels === 6 ? "5.1" : track.channels === 8 ? "7.1" : `${track.channels} ch`}` : name
}

/**
 * Why the TV can't play the release as it is, or nothing: the video's
 * problems (Hi10p, 4:2:2/4:4:4), audio when no track of the file is one the
 * TV plays (DTS, TrueHD, FLAC 5.1), and a file without a seek index.
 */
export function serverConversionReasons(inputs: ConversionInputs): string[] {
    const reasons = [...inputs.videoProblems]
    if (inputs.audio.length > 0 && !inputs.audio.some(track => tvPlaysAudio(track.codec, track.channels))) {
        const kinds = Array.from(new Set(inputs.audio.map(audioName)))
        reasons.push(`${kinds.join(" or ")} audio`)
    } else if (inputs.preferredAudio && !tvPlaysAudio(inputs.preferredAudio.codec, inputs.preferredAudio.channels)) {
        reasons.push(`${audioName(inputs.preferredAudio)} audio in your language`)
    }
    if (!inputs.hasCues) reasons.push("no seek index")
    return reasons
}

/** Shown when the TV hands a release to the server to convert. */
export function conversionNotice(reasons: readonly string[]): string {
    return reasons.length > 0
        ? `This TV can't play this release as it is (${reasons.join(", ")}). The server converts it.`
        : "Playing through the server instead."
}

/**
 * What the server's status says about the conversion (server #376: `capabilities.serverConversion`),
 * or null when it doesn't say (an older server: the TV asks `GET /api/v1/playback/network` instead).
 */
export function statusServerConversion(status: unknown): boolean | null {
    const capabilities = (status as { capabilities?: unknown } | null | undefined)?.capabilities
    if (typeof capabilities !== "object" || capabilities === null) return null
    const value = (capabilities as { serverConversion?: unknown }).serverConversion
    return typeof value === "boolean" ? value : null
}

/**
 * What a start through the server asks for when the TV couldn't play what the server sent (the
 * relayed original, said playable by the server's LG table, or its first conversion): a converted
 * stream whatever the server's table says. Auto, as if the original had stalled, makes the server
 * convert the video (#376: `quality`, `originalStalled`).
 */
export const FORCED_CONVERSION = { quality: "auto", originalStalled: true } as const

/**
 * After the TV failed to decode a stream the server sent: ask it to convert (once per episode)
 * or show the error. Older servers: the error.
 */
export function afterServerStreamFailed(opts: { serverConverts: boolean; forcedTried: boolean }): "force-conversion" | "error" {
    return opts.serverConverts && !opts.forcedTried ? "force-conversion" : "error"
}

/**
 * How a converted stream's HLS is requested, and how its audio track is switched.
 * - A TV with native HLS (every webOS TV): the TV's own player, lighter on a weak TV. The server
 *   (≥ 1.3.0) accepts the session's token in the URL alone (no header, no cookie; child playlists
 *   and segments carry it), and puts the chosen audio track first and DEFAULT, so another track is
 *   asked from the server (`PATCH`) and its playlist loaded again.
 * - Without native HLS (the simulator): hls.js with the client identity headers, and the audio
 *   track switched among hls.js's renditions in the player.
 */
export function convertedStreamRequest(authHeaders: Record<string, string>, nativeHls: boolean): {
    preferMse?: true
    headers?: Record<string, string>
    /** Audio is switched among the player's renditions (hls.js), not by asking the server. */
    audioInPlayer: boolean
} {
    if (nativeHls) return { audioInPlayer: false }
    return { preferMse: true, headers: { ...authHeaders }, audioInPlayer: true }
}

/**
 * The player's audio rendition (its id: position + 1) for a file track of a converted stream.
 * The server's master playlist lists every audio track of the file as a rendition, in the file's
 * order (the session's `audioTracks` order), and marks the file's default track DEFAULT, whatever
 * track was asked for; so the player must pick the rendition itself. Null when the player
 * doesn't list the same renditions (then the server is asked again, `PATCH`).
 */
export function renditionForTrack(serverTracks: readonly { id: number }[], playerAudioCount: number, track: number): number | null {
    const index = serverTracks.findIndex(t => t.id === track)
    if (index < 0 || playerAudioCount !== serverTracks.length || playerAudioCount < 2) return null
    return index + 1
}

/**
 * What follows a converted stream (HLS) the TV failed to play: with the TV's own HLS player,
 * hls.js once (webOS 26 reportedly refuses some native HLS); then the server's forced conversion
 * once; then the error. A relayed original goes straight to the forced conversion.
 */
export function afterConvertedStreamFailed(opts: {
    hls: boolean
    /** The stream played with the TV's own HLS player (not hls.js). */
    nativeHls: boolean
    serverConverts: boolean
    forcedTried: boolean
}): "hls.js" | "force-conversion" | "error" {
    if (opts.hls && opts.nativeHls) return "hls.js"
    return afterServerStreamFailed({ serverConverts: opts.serverConverts, forcedTried: opts.forcedTried })
}

/**
 * Whether a failure of a converted stream on the TV's own HLS player is worth hls.js: a decoding
 * or format error (3, 4), or a network error at the very start (the player refusing the playlist).
 * A network error later is the connection (Wi-Fi cut): the network error shows, as for any stream.
 */
export function nativeHlsFailureWantsHlsJs(code: number | undefined, positionSec: number): boolean {
    if (code === 3 || code === 4) return true
    return code === 2 && positionSec < 2
}

/**
 * The file's audio tracks (and the "silent track" fallback) only describe a relayed original. A
 * converted stream's renditions are the server's (AAC and the like): matching them to the file's
 * tracks would take a converted FLAC 5.1 rendition for a silent one and switch language.
 */
export function fileAudioTracksFor<T>(hls: boolean, tracks: T): T | undefined {
    return hls ? undefined : tracks
}

/** A "no" from the server check is believed this long (an older server would answer 404 to every start otherwise). */
export const PROBE_NO_TTL_MS = 10 * 60_000
/** A "yes" is checked again after this long (and whenever the server is reachable again). */
export const PROBE_YES_TTL_MS = 60 * 60_000

/** Whether the last server check (asked `ageMs` ago; `answer` undefined while in flight) still holds. */
export function probeStillValid(answer: boolean | undefined, ageMs: number): boolean {
    if (answer === undefined) return true
    return ageMs < (answer ? PROBE_YES_TTL_MS : PROBE_NO_TTL_MS)
}

/** A playback session ends after 60 s without requests: the TV checks in every 30 s (the native HLS player may stop fetching while paused). */
export const CONVERSION_KEEPALIVE_MS = 30_000

/** The stream the server's "watch" event hands over is HLS (a conversion), not the relayed file. */
export function isHlsWatch(info: { streamType?: string | null; mimeType?: string | null; streamUrl?: string | null }): boolean {
    return info.streamType === "hls" || /mpegurl/i.test(info.mimeType ?? "") || /\/api\/v1\/playback\/hls\//.test(info.streamUrl ?? "")
}

/** The playback type a debrid start asks for: the link (direct play), the relay, or the server's decision. */
export type DebridStartPlayback = "externalPlayerLink" | "nativeplayer" | "browser"

/**
 * What a start through the server asks for: the server's decision (which
 * converts what the TV can't play) when the server has it, else the relay
 * as before.
 */
export function relayPlaybackType(serverConverts: boolean): Exclude<DebridStartPlayback, "externalPlayerLink"> {
    return serverConverts ? "browser" : "nativeplayer"
}

/** A converted stream's playback session as the server answers it (webapi.PlaybackSession), as far as the TV needs it. */
export type ConversionSessionAnswer = {
    sessionId?: string
    playUrl?: string
    notice?: string
    audio?: { track?: number }
    audioTracks?: { track: number; language?: string; name?: string; codec?: string; channels?: number; default?: boolean }[]
}

/** An audio track of a converted stream, as the player's audio menu lists it (id: the file's track number). */
export type ConversionAudioTrack = { id: number; type: "audio"; title?: string; language?: string; codec?: string; selected: boolean }

/** The file's audio tracks of a session, the one the server plays now selected. */
export function conversionAudioTracks(answer: ConversionSessionAnswer | null | undefined): ConversionAudioTrack[] {
    const playing = answer?.audio?.track
    return (answer?.audioTracks ?? []).map(track => ({
        id: track.track,
        type: "audio" as const,
        title: track.name || undefined,
        language: track.language || undefined,
        codec: track.codec ? (track.channels && track.channels > 2 ? `${track.codec.toUpperCase()} ${track.channels === 6 ? "5.1" : `${track.channels} ch`}` : track.codec.toUpperCase()) : undefined,
        selected: playing !== undefined ? track.track === playing : !!track.default,
    }))
}

/**
 * The URL to load after another audio track was asked for: the session's new
 * playlist, made different from the one playing (a fragment the server never
 * sees) when the server kept the same link, so the player loads it again.
 */
export function playUrlAfterAudioChange(serverUrl: string, current: string, playUrl: string | undefined, track: number): string {
    const next = playUrl ? `${serverUrl}${playUrl}` : current.replace(/#.*$/, "")
    return next === current.replace(/#.*$/, "") || next === current ? `${next.replace(/#.*$/, "")}#audio-${track}` : next
}

/** The server answered that the playback session is over (it ended, or the server restarted). */
export function isSessionEnded(error: unknown): boolean {
    const { status, errorCode } = (typeof error === "object" && error !== null ? error : {}) as { status?: unknown; errorCode?: unknown }
    return errorCode === "SESSION_ENDED" || status === 404 || status === 410
}
