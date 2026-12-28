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
    conversionNotice,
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

function ocrHarness(answers: unknown[]) {
    const timers = new Map<number, { fn: () => void; ms: number }>()
    let next = 1
    let asked = 0
    const set = new OcrTrackSet({
        fetchTracks: () => {
            asked++
            return Promise.resolve(answers.shift())
        },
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
        [{ id: "ocr-3", track: 3, name: "English (OCR, automatic)", language: "eng", state: "working", content: "" }],
        [{ id: "ocr-3", track: 3, name: "English (OCR, automatic)", language: "eng", state: "ready", content: SRT }],
        [{ id: "ocr-3", track: 3, name: "English (OCR, automatic)", language: "eng", state: "ready", content: SRT }],
    ])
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
    h.set.stop()
})

test("an empty or failed OCR track is never added; stopping ends the checks", async () => {
    const h = ocrHarness([[{ id: "ocr-4", track: 4, state: "ready", content: "" }, { id: "ocr-5", track: 5, state: "failed" }]])
    h.set.start()
    await settle()
    assert.deepEqual(h.set.tracks, [])
    h.set.stop()
    h.set.onEvent()
    await settle()
    assert.equal(h.asked(), 1)
})

test("OCR tracks come after the file's tracks; a later subscriber gets what is known", async () => {
    const h = ocrHarness([[{ id: "ocr-3", track: 3, state: "ready", content: SRT }]])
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
            return asked === 1 ? Promise.reject(new Error("down")) : Promise.resolve([{ id: "ocr-3", track: 3, state: "ready", content: SRT }])
        },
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
