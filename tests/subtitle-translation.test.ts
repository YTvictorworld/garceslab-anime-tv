import assert from "node:assert/strict"
import test from "node:test"
import { dropReplacedLine } from "../modules/expo-mpv-player/src/web/streamed-lines.ts"
import {
    translatedTrackToPick,
    translationIsPreferred,
    withoutTranslatedTrack,
    withTranslatedLabel,
} from "../src/features/player/domain/translated-subtitle-pick.ts"
import {
    RETRY_MAX_MS,
    RETRY_MIN_MS,
    STATUS_REFRESH_MS,
    type TranslatedTrackDeps,
    TranslatedTrackSession,
    withTranslatedTrack,
} from "../src/features/subtitle-translation/domain/translated-track-session.ts"
import { TranslatedTrackSlot } from "../src/features/subtitle-translation/domain/translated-track-slot.ts"
import {
    announcementFor,
    announcementIsFresh,
    hasTranslatedLinesNear,
    isPermanentRequestError,
    parseTranslationStatus,
    shouldShowTranslatedTrack,
    toPlayerLines,
    TRANSLATED_TRACK_NUMBER,
    translatedTrackLabel,
    type TranslationLine,
    type TranslationLines,
    type TranslationStatus,
} from "../src/features/subtitle-translation/domain/translation-track.ts"

const TITLE = "Español latino (traducción automática)"
const TRACK = { number: TRANSLATED_TRACK_NUMBER, title: TITLE, lang: "es-419", codec: "S_TEXT/ASS", header: "[Script Info]\u0000" }

function status(over: Partial<TranslationStatus> = {}): TranslationStatus {
    return { state: "translating", jobId: "a1b2c3d4e5f6", progress: 30, seq: 0, track: TRACK, autoTranslate: true, ...over }
}

function line(readOrder: number, start: number, text: string, pending = false): TranslationLine {
    return { trackNumber: TRANSLATED_TRACK_NUMBER, readOrder, start, end: start + 2, text, pending: pending || undefined }
}

async function settle() {
    for (let i = 0; i < 10; i++) await Promise.resolve()
}

/** Fake timers and a scripted server for the session. */
function harness(options: { lines?: (since: number) => Promise<TranslationLines | undefined>; status?: () => Promise<TranslationStatus | undefined> } = {}) {
    const timers = new Map<number, { fn: () => void; ms: number }>()
    let nextId = 1
    const linesAsked: number[] = []
    const positions: [number, boolean][] = []
    let statusAsked = 0
    const deps: TranslatedTrackDeps = {
        fetchLines: (_jobId, since) => {
            linesAsked.push(since)
            return options.lines ? options.lines(since) : Promise.resolve({ jobId: "a1b2c3d4e5f6", seq: since, lines: [] })
        },
        fetchStatus: () => {
            statusAsked++
            return options.status ? options.status() : Promise.resolve(undefined)
        },
        sendPosition: (_jobId, position, paused) => {
            positions.push([position, paused])
            return Promise.resolve(true)
        },
        setTimer: (fn, ms) => {
            const id = nextId++
            timers.set(id, { fn, ms })
            return id
        },
        clearTimer: handle => {
            timers.delete(handle as number)
        },
    }
    return {
        deps,
        linesAsked,
        positions,
        statusAsked: () => statusAsked,
        timers,
        /** Runs the pending timers that wait `ms` (once each). */
        fire(ms: number) {
            for (const [id, timer] of Array.from(timers.entries())) {
                if (timer.ms !== ms) continue
                timers.delete(id)
                timer.fn()
            }
        },
    }
}

test("the translated track shows only for a translation job of the file", () => {
    assert.equal(shouldShowTranslatedTrack(status()), true)
    assert.equal(shouldShowTranslatedTrack(status({ state: "ready" })), true)
    assert.equal(shouldShowTranslatedTrack(status({ state: "offline" })), true)
    for (const state of ["has-spanish", "no-source", "none", "disabled", "failed", "cancelled"] as const) {
        assert.equal(shouldShowTranslatedTrack(status({ state })), false, state)
    }
    assert.equal(shouldShowTranslatedTrack(status({ jobId: undefined })), false)
    assert.equal(shouldShowTranslatedTrack(status({ track: undefined })), false)
    // A timing correction of a Spanish track is not the translation.
    assert.equal(shouldShowTranslatedTrack(status({ kind: "sync" })), false)
    assert.equal(shouldShowTranslatedTrack(null), false)
})

test("the label says \"traduciendo...\" until the total is final, then the percentage; the title once done", () => {
    assert.equal(translatedTrackLabel(TITLE, "translating", 30, false), `${TITLE} · traduciendo...`)
    assert.equal(translatedTrackLabel(TITLE, "queued", 0, false), `${TITLE} · traduciendo...`)
    assert.equal(translatedTrackLabel(TITLE, "translating", 42.4, true), `${TITLE} · 42 %`)
    // Never 100 % while it is still made.
    assert.equal(translatedTrackLabel(TITLE, "translating", 100, true), `${TITLE} · 99 %`)
    assert.equal(translatedTrackLabel(TITLE, "ready", 100, true), TITLE)
    assert.equal(translatedTrackLabel(TITLE, "offline", 30, true), `${TITLE} · no disponible`)
})

test("server lines become the player's lines of track 90001, replaceable by ReadOrder", () => {
    const [player] = toPlayerLines([{ readOrder: 7, start: 1.5, end: 3, text: "{\\i1}Hola", style: "Default", ass: { layer: "0" } }])
    assert.deepEqual(player, { trackNumber: TRANSLATED_TRACK_NUMBER, start: 1.5, end: 3, text: "{\\i1}Hola", style: "Default", ass: { layer: "0" }, id: "subtranslate:7" })
})

test("only a real translation near the position counts, not the dimmed original", () => {
    const lines = [line(1, 100, "orig", true), line(2, 200, "hola")]
    assert.equal(hasTranslatedLinesNear(lines, 100), false)
    assert.equal(hasTranslatedLinesNear(lines, 170), true) // 200 is within 40 s ahead
    assert.equal(hasTranslatedLinesNear(lines, 203), true) // ended 1 s ago
    assert.equal(hasTranslatedLinesNear(lines, 260), false)
})

test("4xx answers stop the requests, except a timeout or a rate limit", () => {
    assert.equal(isPermanentRequestError({ status: 404 }), true)
    assert.equal(isPermanentRequestError({ status: 403 }), true)
    assert.equal(isPermanentRequestError({ status: 408 }), false)
    assert.equal(isPermanentRequestError({ status: 429 }), false)
    assert.equal(isPermanentRequestError({ status: 502 }), false)
    assert.equal(isPermanentRequestError(new Error("network")), false)
})

test("the stream link's payload is read only when it looks like a state", () => {
    assert.equal(parseTranslationStatus(undefined), null)
    assert.equal(parseTranslationStatus({ jobId: "x" }), null)
    assert.equal(parseTranslationStatus({ state: "ready", jobId: "x" })?.state, "ready")
})

test("the session asks for every line first, delivers them to a later subscriber, and replaces by ReadOrder", async () => {
    const answers: TranslationLines[] = [
        { jobId: "a1b2c3d4e5f6", seq: 3, lines: [line(1, 10, "{\\i1}Hello", true), line(2, 14, "Hola 2")] },
        { jobId: "a1b2c3d4e5f6", seq: 4, lines: [line(1, 10, "Hola 1")] },
    ]
    const h = harness({ lines: () => Promise.resolve(answers.shift()) })
    const session = TranslatedTrackSession.from(status(), h.deps)!
    session.start()
    await settle()
    assert.deepEqual(h.linesAsked, [0])
    const seen: string[][] = []
    session.subscribe(lines => seen.push(lines.map(l => `${l.id}=${l.text}`)))
    assert.deepEqual(seen, [["subtranslate:1={\\i1}Hello", "subtranslate:2=Hola 2"]])
    // A chunk event with a newer seq asks for the lines after the last seq.
    session.onChunk({ jobId: "a1b2c3d4e5f6", seq: 4 })
    await settle()
    assert.deepEqual(h.linesAsked, [0, 3])
    assert.deepEqual(seen[1], ["subtranslate:1=Hola 1"])
    assert.equal(session.lineCount, 2)
    // Another job's events are ignored.
    session.onChunk({ jobId: "ffffffffffff", seq: 99 })
    await settle()
    assert.deepEqual(h.linesAsked, [0, 3])
    session.dispose()
})

test("requests are coalesced: one at a time, one more after it", async () => {
    let release: (() => void) | null = null
    const h = harness({
        lines: since => new Promise(resolve => {
            release = () => resolve({ jobId: "a1b2c3d4e5f6", seq: since + 1, lines: [] })
        }),
    })
    const session = TranslatedTrackSession.from(status(), h.deps)!
    session.start()
    session.onChunk({ jobId: "a1b2c3d4e5f6", seq: 5 })
    session.onChunk({ jobId: "a1b2c3d4e5f6", seq: 6 })
    assert.deepEqual(h.linesAsked, [0])
    release!()
    await settle()
    assert.deepEqual(h.linesAsked, [0, 1])
    session.dispose()
})

test("a failed request is retried after 5 s, doubling up to 60 s; a 404 stops everything", async () => {
    let fail: { status?: number } | null = { status: 502 }
    const h = harness({ lines: since => fail ? Promise.reject(fail) : Promise.resolve({ jobId: "a1b2c3d4e5f6", seq: since, lines: [] }) })
    // A finished job: no status checks, only the line requests' retries are timed.
    const session = TranslatedTrackSession.from(status({ state: "ready" }), h.deps)!
    session.start()
    await settle()
    const delays = () => Array.from(h.timers.values()).map(t => t.ms)
    assert.deepEqual(delays(), [RETRY_MIN_MS])
    h.fire(RETRY_MIN_MS)
    await settle()
    assert.deepEqual(delays(), [RETRY_MIN_MS * 2])
    for (let i = 0; i < 6; i++) {
        const [ms] = delays()
        h.fire(ms)
        await settle()
    }
    assert.deepEqual(delays(), [RETRY_MAX_MS])
    // The job was deleted: no retry, no status check, the lines so far stay.
    fail = { status: 404 }
    h.fire(RETRY_MAX_MS)
    await settle()
    assert.equal(h.timers.size, 0)
    const asked = h.linesAsked.length
    session.onChunk({ jobId: "a1b2c3d4e5f6", seq: 50 })
    await settle()
    assert.equal(h.linesAsked.length, asked)
    session.dispose()
})

test("regression: a status check without an answer for the job checks again later", async () => {
    const h = harness({ status: () => Promise.resolve(undefined) })
    const session = TranslatedTrackSession.from(status(), h.deps)!
    session.start()
    await settle()
    h.fire(STATUS_REFRESH_MS)
    await settle()
    assert.equal(h.statusAsked(), 1)
    h.fire(STATUS_REFRESH_MS)
    await settle()
    assert.equal(h.statusAsked(), 2)
    session.dispose()
    assert.equal(h.timers.size, 0)
})

test("the job is checked every 20 s while it runs; the check updates the label and asks for new lines", async () => {
    let labelChanges = 0
    const h = harness({ status: () => Promise.resolve(status({ progress: 55, seq: 2 })) })
    const session = TranslatedTrackSession.from(status(), h.deps)!
    session.subscribeLabel(() => labelChanges++)
    session.start()
    await settle()
    h.fire(STATUS_REFRESH_MS)
    await settle()
    assert.equal(h.statusAsked(), 1)
    // The total isn't known to be final yet: still no percentage.
    assert.equal(session.label, `${TITLE} · traduciendo...`)
    assert.deepEqual(h.linesAsked, [0, 0])
    session.dispose()
    assert.equal(labelChanges, 0)
})

test("regression: the percentage shows only once the server's answer says the total is final", async () => {
    // While the server still reads the file's subtitles their total grows and the percentage could go down.
    const answers: TranslationLines[] = [
        { jobId: "a1b2c3d4e5f6", seq: 1, lines: [line(1, 10, "Hola")], complete: false },
        { jobId: "a1b2c3d4e5f6", seq: 2, lines: [line(2, 12, "Adiós")], complete: true },
    ]
    const h = harness({ lines: () => Promise.resolve(answers.shift()) })
    const session = TranslatedTrackSession.from(status({ progress: 40 }), h.deps)!
    let labelChanges = 0
    session.subscribeLabel(() => labelChanges++)
    session.start()
    await settle()
    assert.equal(session.label, `${TITLE} · traduciendo...`)
    session.onStatus(status({ progress: 35, seq: 2 }))
    await settle()
    assert.equal(session.label, `${TITLE} · 35 %`)
    assert.equal(labelChanges, 1)
    // Done: the title alone, and the last lines are asked for.
    session.onStatus(status({ state: "ready", progress: 100, seq: 2 }))
    await settle()
    assert.equal(session.label, TITLE)
    session.dispose()
})

test("seeks and pauses tell the server where the player is, only while the job runs", async () => {
    const h = harness()
    const session = TranslatedTrackSession.from(status(), h.deps)!
    session.start()
    session.onPosition(600, false)
    session.onStatus(status({ state: "ready" }))
    session.onPosition(30, true)
    await settle()
    assert.deepEqual(h.positions, [[600, false]])
    session.dispose()
})

test("the profile's automatic translation travels with the session; the event never changes it", () => {
    const h = harness()
    const off = TranslatedTrackSession.from(status({ autoTranslate: false }), h.deps)!
    assert.equal(off.autoTranslate, false)
    off.onStatus(status({ autoTranslate: true }))
    assert.equal(off.autoTranslate, false)
    assert.equal(TranslatedTrackSession.from(status({ state: "has-spanish" }), h.deps), null)
})

test("the translated track comes after the file's streamed tracks, its lines through the same subscription", async () => {
    const h = harness({ lines: () => Promise.resolve({ jobId: "a1b2c3d4e5f6", seq: 1, lines: [line(1, 5, "Hola")] }) })
    const session = TranslatedTrackSession.from(status(), h.deps)!
    let unsubscribedBase = false
    const base = {
        tracks: [{ number: 3, title: "English", lang: "eng", codec: "S_TEXT/ASS" }],
        subscribe: (listener: (lines: { trackNumber: number; start: number; end: number; text: string }[]) => void) => {
            listener([{ trackNumber: 3, start: 1, end: 2, text: "Hello" }])
            return () => {
                unsubscribedBase = true
            }
        },
    }
    const merged = withTranslatedTrack(base, session)
    assert.deepEqual(merged.tracks.map(t => t.number), [3, TRANSLATED_TRACK_NUMBER])
    // The header's trailing NUL (Matroska's CodecPrivate) is cut.
    assert.equal(merged.tracks[1].header, "[Script Info]")
    session.start()
    await settle()
    const got: number[] = []
    const off = merged.subscribe(lines => got.push(...lines.map(l => l.trackNumber)))
    assert.deepEqual(got, [3, TRANSLATED_TRACK_NUMBER])
    off()
    assert.equal(unsubscribedBase, true)
    session.dispose()
})

const prefs = (preferredSubtitleLanguages: string) => ({ showSubtitles: true, preferredSubtitleLanguages, ignoredSubtitleLabels: "signs, songs" })
const tracks = [
    { id: 1, language: "eng", title: "English", selected: true, streamNumber: 3 },
    { id: 2, language: "spa", title: "Signs [Spanish]", forced: true, streamNumber: 4 },
    { id: 3, language: "es-419", title: TITLE, streamNumber: TRANSLATED_TRACK_NUMBER },
]

test("the usual start-up choice never sees the translated track", () => {
    assert.deepEqual(withoutTranslatedTrack(tracks, TRANSLATED_TRACK_NUMBER).map(t => t.id), [1, 2])
    assert.deepEqual(withoutTranslatedTrack(tracks, null).map(t => t.id), [1, 2, 3])
})

test("the translation is the profile's pick only when Spanish ranks before the file's other languages", () => {
    assert.equal(translationIsPreferred(tracks, TRANSLATED_TRACK_NUMBER, prefs("es-419, spa, eng")), true)
    assert.equal(translationIsPreferred(tracks, TRANSLATED_TRACK_NUMBER, prefs("eng, spa")), false)
    assert.equal(translationIsPreferred(tracks.slice(0, 2), TRANSLATED_TRACK_NUMBER, prefs("spa")), false)
})

test("the player switches to the translation once, when it has lines near the position, never over the viewer's pick", () => {
    const base = { tracks, translatedNumber: TRANSLATED_TRACK_NUMBER, prefs: prefs("es-419, spa, eng"), autoTranslate: true, userChose: false, done: false, linesNear: true }
    assert.equal(translatedTrackToPick(base), 3)
    assert.equal(translatedTrackToPick({ ...base, linesNear: false }), null)
    assert.equal(translatedTrackToPick({ ...base, userChose: true }), null)
    assert.equal(translatedTrackToPick({ ...base, autoTranslate: false }), null)
    assert.equal(translatedTrackToPick({ ...base, done: true }), null)
    assert.equal(translatedTrackToPick({ ...base, prefs: { ...base.prefs, showSubtitles: false } }), null)
    assert.equal(translatedTrackToPick({ ...base, prefs: prefs("eng, spa") }), null)
    assert.equal(translatedTrackToPick({ ...base, tracks: tracks.map(t => ({ ...t, selected: t.id === 3 })) }), null)
})

test("the subtitle list names the translated track by its live label", () => {
    const labelled = withTranslatedLabel(tracks, TRANSLATED_TRACK_NUMBER, `${TITLE} · 42 %`)
    assert.equal(labelled[2].title, `${TITLE} · 42 %`)
    assert.equal(labelled[0], tracks[0])
    assert.equal(withTranslatedLabel(tracks, TRANSLATED_TRACK_NUMBER, null), tracks)
})

test("regression: a replaced streamed line leaves its track, so the original and the translation never show together", () => {
    const original = { start: 10, end: 12, text: "orig" }
    const other = { start: 14, end: 16, text: "x" }
    const cues = [original, other]
    const chunkA = { data: "0,0,Default,,0,0,0,,orig", start: 10000, duration: 2000 }
    const chunkB = { data: "1,0,Default,,0,0,0,,x", start: 14000, duration: 2000 }
    const chunks = [chunkA, chunkB]
    assert.equal(dropReplacedLine(cues, chunks, { key: "k", cue: original, chunk: chunkA }), 0)
    assert.deepEqual(cues, [other])
    assert.deepEqual(chunks, [chunkB])
    // Already gone, or a text-only track: nothing else is touched.
    assert.equal(dropReplacedLine(cues, chunks, { key: "k", cue: original, chunk: chunkA }), -1)
    assert.equal(dropReplacedLine(cues, undefined, { key: "k", cue: null, chunk: chunkB }), -1)
    assert.deepEqual(cues, [other])
})

function slotDeps(h: ReturnType<typeof harness>, jobs: { id: string; mediaId: number; episode: number; kind?: string }[], statusOf: (id: string) => TranslationStatus | undefined) {
    let jobsAsked = 0
    const deps = {
        ...h.deps,
        fetchJobs: () => {
            jobsAsked++
            return Promise.resolve(jobs)
        },
        fetchStatus: (id: string) => Promise.resolve(statusOf(id)),
    }
    return { deps, jobsAsked: () => jobsAsked }
}

test("the track is there from the start when the link brought the job", () => {
    const h = harness()
    const { deps } = slotDeps(h, [], () => undefined)
    const slot = new TranslatedTrackSlot(status(), { mediaId: 21, episode: 5 }, deps)
    assert.deepEqual(slot.tracks.map(t => t.number), [TRANSLATED_TRACK_NUMBER])
    assert.equal(slot.autoTranslate, true)
    slot.dispose()
})

test("regression: a job the server starts after the stream (OCR of image subtitles) adds the track while playing", async () => {
    const h = harness({ lines: () => Promise.resolve({ jobId: "a1b2c3d4e5f6", seq: 1, lines: [line(1, 5, "Hola")] }) })
    const { deps } = slotDeps(h, [{ id: "a1b2c3d4e5f6", mediaId: 21, episode: 5, kind: "translate" }], () => status())
    // The link said there was nothing to translate from yet.
    const slot = new TranslatedTrackSlot({ state: "no-source" }, { mediaId: 21, episode: 5 }, deps)
    assert.deepEqual(slot.tracks, [])
    const added: number[][] = []
    const lines: string[] = []
    let labels = 0
    slot.subscribeTracks(tracks => added.push(tracks.map(t => t.number)))
    slot.subscribe(got => lines.push(...got.map(l => l.text)))
    slot.subscribeLabel(() => labels++)
    slot.start()
    // The job's event (sent to this TV, without the track).
    slot.onStatus({ state: "translating", jobId: "a1b2c3d4e5f6", progress: 3, seq: 1 })
    await settle()
    await settle()
    assert.deepEqual(added, [[TRANSLATED_TRACK_NUMBER]])
    assert.deepEqual(lines, ["Hola"])
    assert.ok(labels >= 1)
    assert.equal(slot.label, `${TITLE} · traduciendo...`)
    slot.dispose()
})

test("another episode's job is never put on this playback, and is looked up once", async () => {
    const h = harness()
    const { deps, jobsAsked } = slotDeps(h, [{ id: "ffffffffffff", mediaId: 21, episode: 4 }], () => status({ jobId: "ffffffffffff" }))
    const slot = new TranslatedTrackSlot(null, { mediaId: 21, episode: 5 }, deps)
    slot.start()
    slot.onStatus({ state: "translating", jobId: "ffffffffffff" })
    await settle()
    slot.onChunk({ jobId: "ffffffffffff", seq: 3 })
    await settle()
    assert.deepEqual(slot.tracks, [])
    assert.equal(jobsAsked(), 1)
    slot.dispose()
})

test("a relayed or converted stream gets its track from the server's announcement for this episode", () => {
    const h = harness()
    const { deps } = slotDeps(h, [], () => undefined)
    const slot = new TranslatedTrackSlot(null, { mediaId: 21, episode: 5 }, deps)
    const added: number[][] = []
    slot.subscribeTracks(tracks => added.push(tracks.map(t => t.number)))
    slot.onAnnouncement({ mediaId: 21, episodeNumber: 4, subtitleTranslation: status() })
    assert.deepEqual(slot.tracks, [])
    slot.onAnnouncement({ mediaId: 21, episodeNumber: 5, subtitleTranslation: status() })
    assert.deepEqual(added, [[TRANSLATED_TRACK_NUMBER]])
    assert.equal(announcementFor({ mediaId: 21, episodeNumber: 5, subtitleTranslation: { state: "none" } }, 21, 5)?.state, "none")
    assert.equal(announcementFor(null, 21, 5), null)
    slot.dispose()
})

test("the merge lists a track that appears later through the tracks subscription", async () => {
    const h = harness()
    const { deps } = slotDeps(h, [], () => undefined)
    const slot = new TranslatedTrackSlot(null, { mediaId: 21, episode: 5 }, deps)
    const base = { tracks: [{ number: 3 }], subscribe: () => () => {} }
    const merged = withTranslatedTrack(base, slot)
    assert.deepEqual(merged.tracks.map(t => t.number), [3])
    const lists: number[][] = []
    merged.subscribeTracks!(tracks => lists.push(tracks.map(t => t.number)))
    slot.onAnnouncement({ mediaId: 21, episodeNumber: 5, subtitleTranslation: status() })
    assert.deepEqual(lists, [[3, TRANSLATED_TRACK_NUMBER]])
    slot.dispose()
})

test("regression: an announcement from before the last stream start is another release's and is ignored", () => {
    assert.equal(announcementIsFresh(5_000, 4_000), true)
    assert.equal(announcementIsFresh(3_000, 4_000), false)
})

test("a newer announcement with another job replaces the track's job; the same job again changes nothing", () => {
    const h = harness()
    const { deps } = slotDeps(h, [], () => undefined)
    const slot = new TranslatedTrackSlot(null, { mediaId: 21, episode: 5 }, deps)
    slot.onAnnouncement({ mediaId: 21, episodeNumber: 5, subtitleTranslation: status({ jobId: "aaaaaaaaaaaa" }) })
    const first = slot.session
    slot.onAnnouncement({ mediaId: 21, episodeNumber: 5, subtitleTranslation: status({ jobId: "aaaaaaaaaaaa" }) })
    assert.equal(slot.session, first)
    slot.onAnnouncement({ mediaId: 21, episodeNumber: 5, subtitleTranslation: status({ jobId: "bbbbbbbbbbbb" }) })
    assert.equal(slot.session?.jobId, "bbbbbbbbbbbb")
    slot.dispose()
})
