import assert from "node:assert/strict"
import test from "node:test"
import { directPlayFailureAction, isRetryableDirectFailure, RELAY_NOTICE } from "../src/features/direct-play/domain/direct-play-policy.ts"
import {
    OCR_REFRESH_MS,
    OCR_TRACK_NUMBER_BASE,
    OcrTrackSet,
    parseOcrTracks,
    parseSrtLines,
    withOcrTracks,
} from "../src/features/direct-play/domain/ocr-tracks.ts"
import {
    afterServerStreamFailed,
    conversionAudioTracks,
    convertedStreamRequest,
    FORCED_CONVERSION,
    conversionNotice,
    isSessionEnded,
    playUrlAfterAudioChange,
    probeStillValid,
    statusServerConversion,
    isHlsWatch,
    relayPlaybackType,
    serverConversionReasons,
    tvClientProfile,
    tvPlaysAudio,
} from "../src/features/direct-play/domain/server-conversion.ts"

async function settle() {
    for (let i = 0; i < 10; i++) await Promise.resolve()
}

test("the TV sends only its preset and model; the server keeps its own table", () => {
    assert.deepEqual(tvClientProfile("OLED55C3"), { preset: "lg-webos", model: "OLED55C3" })
    assert.deepEqual(tvClientProfile(undefined), { preset: "lg-webos" })
    assert.deepEqual(tvClientProfile("  "), { preset: "lg-webos" })
})

test("the TV plays the audio of the server's LG webOS table: no DTS, no TrueHD, FLAC and Opus in stereo", () => {
    assert.equal(tvPlaysAudio("aac", 6), true)
    assert.equal(tvPlaysAudio("eac3", 8), true)
    assert.equal(tvPlaysAudio("ac3"), true)
    assert.equal(tvPlaysAudio("flac", 2), true)
    assert.equal(tvPlaysAudio("flac", 6), false)
    assert.equal(tvPlaysAudio("opus", 6), false)
    assert.equal(tvPlaysAudio("dts", 2), false)
    assert.equal(tvPlaysAudio("truehd", 8), false)
})

test("a release goes to the server's conversion for Hi10p video, unplayable audio or no seek index", () => {
    const fine = { videoProblems: [], audio: [{ codec: "aac", channels: 2 }], hasCues: true }
    assert.deepEqual(serverConversionReasons(fine), [])
    // Hi10p.
    assert.deepEqual(serverConversionReasons({ ...fine, videoProblems: ["10-bit H.264 (Hi10P)"] }), ["10-bit H.264 (Hi10P)"])
    // Only DTS and FLAC 5.1: the audio is converted.
    assert.deepEqual(serverConversionReasons({ ...fine, audio: [{ codec: "dts", channels: 6 }, { codec: "flac", channels: 6 }] }), ["DTS 5.1 or FLAC 5.1 audio"])
    assert.deepEqual(serverConversionReasons({ ...fine, audio: [{ codec: "truehd", channels: 8 }] }), ["TrueHD 7.1 audio"])
    // One track the TV plays is enough (the player picks it).
    assert.deepEqual(serverConversionReasons({ ...fine, audio: [{ codec: "dts", channels: 6 }, { codec: "ac3", channels: 6 }] }), [])
    // Without a seek index.
    assert.deepEqual(serverConversionReasons({ ...fine, hasCues: false }), ["no seek index"])
    assert.match(conversionNotice(["DTS 5.1 audio"]), /can't play this release as it is \(DTS 5\.1 audio\)\. The server converts it\./)
})

test("a start through the server asks for the server's decision only when the server has it", () => {
    assert.equal(relayPlaybackType(true), "browser")
    assert.equal(relayPlaybackType(false), "nativeplayer")
})

test("the server's watch event of a converted stream is HLS, the relayed file is not", () => {
    assert.equal(isHlsWatch({ streamType: "hls" }), true)
    assert.equal(isHlsWatch({ mimeType: "application/vnd.apple.mpegurl" }), true)
    assert.equal(isHlsWatch({ streamType: "native", streamUrl: "{{SERVER_URL}}/api/v1/playback/hls/abc/master.m3u8?token=x" }), true)
    assert.equal(isHlsWatch({ streamType: "debrid", mimeType: "video/x-matroska", streamUrl: "{{SERVER_URL}}/api/v1/directstream/stream" }), false)
})

test("a release the TV can't play goes through the server at once, once per episode", () => {
    const base = { loud: false, relayTried: false, canRetry: true, playedSec: 0, canRetryDirect: true, notice: "This TV can't play this release as it is (DTS audio). The server converts it." }
    assert.deepEqual(directPlayFailureAction("format", base), { type: "retry-relay", notice: base.notice })
    assert.deepEqual(directPlayFailureAction("format", { ...base, notice: undefined }), { type: "retry-relay", notice: RELAY_NOTICE })
    assert.equal(directPlayFailureAction("format", { ...base, relayTried: true }).type, "error")
    // A fresh link has the same codecs: never a direct retry.
    assert.equal(isRetryableDirectFailure("format", "unsupported", { headerRead: true, videoProblems: 1 }), false)
})

test("SRT text becomes the OCR track's lines", () => {
    const srt = "1\r\n00:00:01,500 --> 00:00:03,000\r\nHello\r\nthere\r\n\r\n2\n00:01:02.25 --> 00:01:04,000 X1:0\nBye\n\nbroken\n"
    assert.deepEqual(parseSrtLines(srt, 80003), [
        { trackNumber: 80003, start: 1.5, end: 3, text: "Hello\\Nthere" },
        { trackNumber: 80003, start: 62.25, end: 64, text: "Bye" },
    ])
    assert.deepEqual(parseOcrTracks([{ id: "ocr-3", track: 3, state: "ready" }, { id: 1 }, null]).map(t => t.id), ["ocr-3"])
    assert.deepEqual(parseOcrTracks({ error: "x" }), [])
})

function ocrHarness(answers: unknown[], options: { texts?: Record<string, string>; enabled?: boolean } = {}) {
    const timers = new Map<number, { fn: () => void; ms: number }>()
    let next = 1
    let asked = 0
    const textsAsked: string[] = []
    const set = new OcrTrackSet({
        fetchTracks: () => {
            asked++
            return Promise.resolve(answers.shift())
        },
        fetchTrackText: (id) => {
            textsAsked.push(id)
            return Promise.resolve(options.texts?.[id] ?? "")
        },
        enabled: options.enabled === undefined ? undefined : () => Promise.resolve(options.enabled!),
        setTimer: (fn, ms) => {
            const id = next++
            timers.set(id, { fn, ms })
            return id
        },
        clearTimer: handle => {
            timers.delete(handle as number)
        },
    })
    return {
        set,
        asked: () => asked,
        textsAsked,
        timers,
        fire() {
            for (const [id, timer] of Array.from(timers.entries())) {
                timers.delete(id)
                timer.fn()
            }
        },
    }
}

const SRT = "1\n00:00:01,000 --> 00:00:02,000\nHello\n"

test("an OCR track is added once it is ready, with its lines; a working one is checked every minute", async () => {
    const h = ocrHarness([
        [{ id: "ocr-3", track: 3, name: "English (OCR, automatic)", language: "eng", state: "working" }],
        [{ id: "ocr-3", track: 3, name: "English (OCR, automatic)", language: "eng", state: "ready" }],
        [{ id: "ocr-3", track: 3, name: "English (OCR, automatic)", language: "eng", state: "ready" }],
    ], { texts: { "ocr-3": SRT } })
    const trackLists: number[][] = []
    const lines: number[] = []
    h.set.subscribeTracks(tracks => trackLists.push(tracks.map(t => t.number)))
    h.set.subscribe(got => lines.push(...got.map(l => l.trackNumber)))
    h.set.start()
    await settle()
    assert.equal(h.asked(), 1)
    assert.deepEqual(trackLists, [])
    assert.deepEqual(Array.from(h.timers.values()).map(t => t.ms), [OCR_REFRESH_MS])
    h.fire()
    await settle()
    assert.deepEqual(trackLists, [[OCR_TRACK_NUMBER_BASE + 3]])
    assert.deepEqual(lines, [OCR_TRACK_NUMBER_BASE + 3])
    assert.equal(h.set.tracks[0].title, "English (OCR, automatic)")
    assert.equal(h.timers.size, 0)
    // The server's event asks again; the same track is not added twice.
    h.set.onEvent()
    await settle()
    assert.equal(h.asked(), 3)
    assert.deepEqual(trackLists, [[OCR_TRACK_NUMBER_BASE + 3]])
    // The list comes without the text; a ready track's text is asked for once.
    assert.deepEqual(h.textsAsked, ["ocr-3"])
    h.set.stop()
})

test("an empty or failed OCR track is never added; stopping ends the checks", async () => {
    const h = ocrHarness([
        [{ id: "ocr-4", track: 4, state: "ready" }, { id: "ocr-5", track: 5, state: "failed" }],
        [{ id: "ocr-4", track: 4, state: "ready" }],
    ])
    h.set.start()
    await settle()
    assert.deepEqual(h.set.tracks, [])
    // An empty ready track isn't read again.
    h.set.onEvent()
    await settle()
    assert.deepEqual(h.textsAsked, ["ocr-4"])
    h.set.stop()
    h.set.onEvent()
    await settle()
    assert.equal(h.asked(), 2)
})

test("OCR tracks come after the file's tracks; a later subscriber gets what is known", async () => {
    const h = ocrHarness([[{ id: "ocr-3", track: 3, state: "ready" }]], { texts: { "ocr-3": SRT } })
    const base = {
        tracks: [{ number: 2, title: "English" }],
        subscribe: (listener: (lines: { trackNumber: number }[]) => void) => {
            listener([{ trackNumber: 2 }])
            return () => {}
        },
    }
    const merged = withOcrTracks(base, h.set)
    assert.deepEqual(merged.tracks.map(t => t.number), [2])
    const lists: number[][] = []
    merged.subscribeTracks!(tracks => lists.push(tracks.map(t => t.number)))
    h.set.start()
    await settle()
    assert.deepEqual(lists, [[2, OCR_TRACK_NUMBER_BASE + 3]])
    const got: number[] = []
    merged.subscribe(lines => got.push(...lines.map(l => l.trackNumber)))
    assert.deepEqual(got, [2, OCR_TRACK_NUMBER_BASE + 3])
    // A playback made after the track was ready lists it from the start.
    assert.deepEqual(withOcrTracks(base, h.set).tracks.map(t => t.number), [2, OCR_TRACK_NUMBER_BASE + 3])
    h.set.stop()
})

test("the server's conversion errors reach the TV's start error as they are (plain words, no service name)", async () => {
    const { startErrorText } = await import("../src/shared/utils/server-errors.ts")
    for (const message of [
        "The server is already converting as many videos as it can. Try again in a few minutes, or pick another release.",
        "The server is too hot to convert video right now. Try again in a few minutes, or pick another release.",
        "This server can't convert video right now, and this release's video (10-bit H.264) can't play on this device. Pick another release.",
        "The link to this episode expired. Press play again.",
        "The server couldn't read this episode's file. Try another release.",
    ]) {
        assert.equal(startErrorText(message, "fallback"), message)
    }
})

test("regression: a failed OCR list request is asked again a minute later", async () => {
    let asked = 0
    const timers: { fn: () => void; ms: number }[] = []
    const set = new OcrTrackSet({
        fetchTracks: () => {
            asked++
            return asked === 1 ? Promise.reject(new Error("down")) : Promise.resolve([{ id: "ocr-3", track: 3, state: "ready" }])
        },
        fetchTrackText: () => Promise.resolve(SRT),
        setTimer: (fn, ms) => timers.push({ fn, ms }),
        clearTimer: () => {},
    })
    set.start()
    await settle()
    assert.deepEqual(timers.map(t => t.ms), [OCR_REFRESH_MS])
    timers.shift()!.fn()
    await settle()
    assert.equal(asked, 2)
    assert.equal(set.tracks.length, 1)
    set.stop()
})

test("OCR events of other files are left alone once this file's key is known", async () => {
    const h = ocrHarness([
        [{ id: "ocr-3", track: 3, state: "working" }],
        [{ id: "ocr-3", track: 3, state: "working" }],
        [{ id: "ocr-3", track: 3, state: "ready" }],
    ], { texts: { "ocr-3": SRT } })
    h.set.start()
    await settle()
    // This file's event teaches its key.
    h.set.onEvent({ fileKey: "file-a", id: "ocr-3" })
    await settle()
    assert.equal(h.asked(), 2)
    h.set.onEvent({ fileKey: "file-b", id: "ocr-1" })
    await settle()
    assert.equal(h.asked(), 2)
    h.set.onEvent({ fileKey: "file-a", id: "ocr-3" })
    await settle()
    assert.equal(h.asked(), 3)
    assert.equal(h.set.tracks.length, 1)
    h.set.stop()
})

test("with a server without OCR nothing is asked, not even on events", async () => {
    const h = ocrHarness([[]], { enabled: false })
    h.set.start()
    await settle()
    h.set.onEvent({ fileKey: "x", id: "ocr-1" })
    await settle()
    assert.equal(h.asked(), 0)
})

test("the audio track in the profile's language that the TV can't play is converted, not swapped for a dub", () => {
    const base = { videoProblems: [], audio: [{ codec: "dts", channels: 6 }, { codec: "aac", channels: 2 }], hasCues: true }
    assert.deepEqual(serverConversionReasons({ ...base, preferredAudio: { codec: "dts", channels: 6 } }), ["DTS 5.1 audio in your language"])
    assert.deepEqual(serverConversionReasons({ ...base, preferredAudio: { codec: "aac", channels: 2 } }), [])
    assert.deepEqual(serverConversionReasons({ ...base, preferredAudio: null }), [])
})

test("a converted stream's audio menu is the server's list of the file's tracks", () => {
    const answer = { audio: { track: 2 }, audioTracks: [{ track: 2, language: "jpn", name: "Japanese", codec: "dts", channels: 6 }, { track: 3, language: "eng", codec: "aac", channels: 2, default: true }] }
    assert.deepEqual(conversionAudioTracks(answer), [
        { id: 2, type: "audio", title: "Japanese", language: "jpn", codec: "DTS 5.1", selected: true },
        { id: 3, type: "audio", title: undefined, language: "eng", codec: "AAC", selected: false },
    ])
    assert.deepEqual(conversionAudioTracks(null), [])
    // Without the server's choice, the file's default track.
    assert.equal(conversionAudioTracks({ audioTracks: answer.audioTracks }).find(t => t.selected)?.id, 3)
})

test("another audio track loads the session's new playlist, or the same one again", () => {
    const server = "http://192.0.2.10:43211"
    const playing = `${server}/api/v1/playback/hls/s1/master.m3u8?token=a`
    assert.equal(playUrlAfterAudioChange(server, playing, "/api/v1/playback/hls/s1/master.m3u8?token=b", 3), `${server}/api/v1/playback/hls/s1/master.m3u8?token=b`)
    assert.equal(playUrlAfterAudioChange(server, playing, "/api/v1/playback/hls/s1/master.m3u8?token=a", 3), `${playing}#audio-3`)
    assert.equal(playUrlAfterAudioChange(server, `${playing}#audio-3`, undefined, 2), `${playing}#audio-2`)
})

test("an ended playback session is recognised", () => {
    assert.equal(isSessionEnded({ status: 404, errorCode: "SESSION_ENDED" }), true)
    assert.equal(isSessionEnded({ status: 404 }), true)
    assert.equal(isSessionEnded({ status: 503, errorCode: "TRANSCODE_BUSY" }), false)
    assert.equal(isSessionEnded(new Error("network")), false)
})

test("the server check: the status's capability first; a no is kept 10 minutes, a yes an hour", () => {
    assert.equal(statusServerConversion({ capabilities: { serverConversion: true } }), true)
    assert.equal(statusServerConversion({ capabilities: { serverConversion: false } }), false)
    assert.equal(statusServerConversion({ capabilities: {} }), null)
    assert.equal(statusServerConversion({ version: "3" }), null)
    assert.equal(probeStillValid(undefined, 10 * 3600_000), true)
    assert.equal(probeStillValid(false, 9 * 60_000), true)
    assert.equal(probeStillValid(false, 11 * 60_000), false)
    assert.equal(probeStillValid(true, 59 * 60_000), true)
    assert.equal(probeStillValid(true, 61 * 60_000), false)
})

test("the TV failing on the server's stream asks for a converted one once, then the error", () => {
    assert.equal(afterServerStreamFailed({ serverConverts: true, forcedTried: false }), "force-conversion")
    assert.equal(afterServerStreamFailed({ serverConverts: true, forcedTried: true }), "error")
    assert.equal(afterServerStreamFailed({ serverConverts: false, forcedTried: false }), "error")
    // Auto as if the original stalled: the server converts the video whatever its table says.
    assert.deepEqual(FORCED_CONVERSION, { quality: "auto", originalStalled: true })
})

test("regression: with a server that converts, the error never says the server can't transcode streams", async () => {
    const { streamFailureMessage } = await import("../src/lib/player/direct-stream-format.ts")
    const codecs = { video: "HEVC", audio: ["AAC 2.0"], riskyAudio: [], videoProblems: [], audioTracks: [] }
    const converting = streamFailureMessage(codecs, { serverConverts: true })
    assert.equal(converting, "The TV couldn't play this episode (HEVC, AAC 2.0), even converted by the server. Try again, pick another release, or go back.")
    assert.doesNotMatch(converting, /can't transcode/)
    // An older server keeps the old advice.
    assert.match(streamFailureMessage(codecs), /can't transcode torrent or debrid streams/)
})

test("the webOS TV Simulator is recognised by its user agent; a real TV never is", async () => {
    const { isWebOSSimulator } = await import("../src/features/direct-play/domain/simulator.ts")
    assert.equal(isWebOSSimulator("Mozilla/5.0 (X11; Linux x86_64) AppleWebKit/537.36 (KHTML, like Gecko) webos-simulator/1.4.1 Chrome/120.0.0.0 Electron/28.0.0 Safari/537.36"), true)
    assert.equal(isWebOSSimulator("Mozilla/5.0 (Web0S; Linux/SmartTV) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/94.0.4606.128 Safari/537.36 WebAppManager"), false)
    assert.equal(isWebOSSimulator(undefined), false)
})

test("in the simulator, with a converting server, debrid streams start through the server's decision", async () => {
    const { simulatorStartPlayback } = await import("../src/features/direct-play/domain/simulator.ts")
    assert.equal(simulatorStartPlayback("externalPlayerLink", { simulator: true, serverConverts: true }), "browser")
    // A real TV keeps direct play; an older server keeps today's behaviour.
    assert.equal(simulatorStartPlayback("externalPlayerLink", { simulator: false, serverConverts: true }), "externalPlayerLink")
    assert.equal(simulatorStartPlayback("externalPlayerLink", { simulator: true, serverConverts: false }), "externalPlayerLink")
    assert.equal(simulatorStartPlayback("nativeplayer", { simulator: true, serverConverts: true }), "nativeplayer")
})

test("the simulator declares a browser profile without MKV and with hls.js, so the server makes HLS it plays", async () => {
    const { simulatorClientProfile } = await import("../src/features/direct-play/domain/simulator.ts")
    const profile = simulatorClientProfile()
    assert.equal(profile.preset, "browser")
    assert.deepEqual(profile.containers, ["mp4", "hls-ts"])
    assert.equal(profile.hls, "mse")
    assert.deepEqual(profile.video.map(v => v.codec), ["h264"])
    // No AC-3/E-AC-3/DTS: the server converts those to AAC.
    assert.deepEqual(profile.audio.map(a => a.codec).sort(), ["aac", "flac", "mp3", "opus"])
})

test("regression: the simulator is found by its device info even with a real TV's user agent", async () => {
    const { isWebOSSimulatorDevice } = await import("../src/features/direct-play/domain/simulator.ts")
    const tvAgent = "Mozilla/5.0 (Web0S; Linux/SmartTV) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/132.0.0.0 Safari/537.36 WebAppManager"
    assert.equal(isWebOSSimulatorDevice({ userAgent: tvAgent, deviceInfo: JSON.stringify({ modelName: "WEBOS26_SIMULATOR", platformVersion: "26.0.0" }) }), true)
    assert.equal(isWebOSSimulatorDevice({ userAgent: tvAgent, deviceInfo: { modelName: "webOS_simulator" } }), true)
    // A real TV.
    assert.equal(isWebOSSimulatorDevice({ userAgent: tvAgent, deviceInfo: JSON.stringify({ modelName: "OLED55C3PUA" }) }), false)
    assert.equal(isWebOSSimulatorDevice({ userAgent: tvAgent, deviceInfo: "not json" }), false)
    assert.equal(isWebOSSimulatorDevice({ userAgent: tvAgent }), false)
    // The user agent still counts where a simulator says it there.
    assert.equal(isWebOSSimulatorDevice({ userAgent: "Mozilla/5.0 webos-simulator/1.4 Chrome/120" }), true)
})

test("a converted stream plays with the TV's own HLS player; hls.js with headers only without native HLS", () => {
    const headers = { "X-Seanime-Client-Id": "c1", "X-Seanime-Client-Id-Proof": "p1", "X-Seanime-Client-Platform": "mobile" }
    // A TV (native HLS): the session's token in the URL is enough (server >= 1.3.0); the chosen
    // audio track is the server's DEFAULT rendition, so another one is asked from the server.
    assert.deepEqual(convertedStreamRequest(headers, true), { audioInPlayer: false })
    // The simulator (no native HLS): hls.js, the client identity headers, renditions switched in the player.
    const simulator = convertedStreamRequest(headers, false)
    assert.equal(simulator.preferMse, true)
    assert.deepEqual(simulator.headers, headers)
    assert.notEqual(simulator.headers, headers)
    assert.equal(simulator.audioInPlayer, true)
})

test("regression: switching the audio of a converted stream picks the player's rendition of that track", async () => {
    const { renditionForTrack } = await import("../src/features/direct-play/domain/server-conversion.ts")
    // A dual-audio release: the master lists both tracks (file order) and marks Japanese DEFAULT,
    // whatever track was asked for, so the PATCH alone left the player on Japanese.
    const tracks = [{ id: 2 }, { id: 3 }]
    assert.equal(renditionForTrack(tracks, 2, 3), 2)
    assert.equal(renditionForTrack(tracks, 2, 2), 1)
    // The player doesn't list the same renditions (one rendition, or none yet): ask the server.
    assert.equal(renditionForTrack(tracks, 1, 3), null)
    assert.equal(renditionForTrack(tracks, 0, 3), null)
    assert.equal(renditionForTrack(tracks, 2, 9), null)
})

test("regression: a converted stream's renditions are never matched to the file's tracks (no switch away from a converted FLAC 5.1)", async () => {
    const { fileAudioTracksFor } = await import("../src/features/direct-play/domain/server-conversion.ts")
    const fileTracks = [{ codec: "FLAC 5.1", support: "broken" }, { codec: "AAC 2.0", support: "plays" }]
    assert.equal(fileAudioTracksFor(true, fileTracks), undefined)
    assert.equal(fileAudioTracksFor(false, fileTracks), fileTracks)
})

test("a converted stream the TV's own HLS player fails on tries hls.js first, then the forced conversion, then the error", async () => {
    const { afterConvertedStreamFailed } = await import("../src/features/direct-play/domain/server-conversion.ts")
    assert.equal(afterConvertedStreamFailed({ hls: true, nativeHls: true, serverConverts: true, forcedTried: false }), "hls.js")
    assert.equal(afterConvertedStreamFailed({ hls: true, nativeHls: false, serverConverts: true, forcedTried: false }), "force-conversion")
    assert.equal(afterConvertedStreamFailed({ hls: true, nativeHls: false, serverConverts: true, forcedTried: true }), "error")
    // A relayed original: straight to the forced conversion.
    assert.equal(afterConvertedStreamFailed({ hls: false, nativeHls: false, serverConverts: true, forcedTried: false }), "force-conversion")
})

test("regression: an OCR track that was ready but empty is read again once the server read it again", async () => {
    const h = ocrHarness([
        [{ id: "ocr-4", track: 4, state: "ready" }],
        [{ id: "ocr-4", track: 4, state: "working" }],
        [{ id: "ocr-4", track: 4, state: "ready" }],
    ], { texts: {} })
    h.set.start()
    await settle()
    assert.deepEqual(h.textsAsked, ["ocr-4"])
    h.set.onEvent()
    await settle()
    h.set.onEvent()
    await settle()
    assert.deepEqual(h.textsAsked, ["ocr-4", "ocr-4"])
    h.set.stop()
})

test("regression: hls.js after the TV's own HLS player only for a format error, or a network error at the very start", async () => {
    const { nativeHlsFailureWantsHlsJs } = await import("../src/features/direct-play/domain/server-conversion.ts")
    assert.equal(nativeHlsFailureWantsHlsJs(3, 600), true)
    assert.equal(nativeHlsFailureWantsHlsJs(4, 0), true)
    // The player refusing the playlist at once.
    assert.equal(nativeHlsFailureWantsHlsJs(2, 0), true)
    // A Wi-Fi cut mid-episode: the network error shows, as for any stream.
    assert.equal(nativeHlsFailureWantsHlsJs(2, 600), false)
    assert.equal(nativeHlsFailureWantsHlsJs(1, 0), false)
})
