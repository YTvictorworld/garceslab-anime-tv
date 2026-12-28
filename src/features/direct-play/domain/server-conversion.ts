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
