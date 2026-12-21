import assert from "node:assert/strict"
import test from "node:test"
import { audioTrackTitle, type BrowserAudioTrackInfo, matchAudioTracks } from "../modules/expo-mpv-player/src/web/audio-tracks.ts"
import { chooseAudioTrack, createAudioAutoSelect, findPreferredTrack, type AudioSelectionTrack } from "../src/features/player/domain/track-matching.ts"
import { describeTVAudioTrack, mkvAudioCodec, type TVAudioTrack } from "../src/lib/webos/tv-audio.ts"

/*
 * The preferred audio language (Japanese) must be playing at start, whatever
 * track the file flags as default, however the player reports its tracks
 * during the start of playback. The real case: "One Piece ... S22E043 1080p CR
 * WEBRip DUAL AAC 2.0 AV1-knyf1e.mkv", debrid direct play on webOS, server
 * trackprobe audio="en:eac3, ja:aac", English first and flagged default.
 */

const JAPANESE = { preferredAudioLanguages: "jpn, jp, ja, japanese" }

/** The file's audio tracks as direct play describes them (direct-stream-format.ts). */
function fileTracks(...list: Array<{ codecId: string; channels?: number; language?: string; title?: string; default?: boolean }>): TVAudioTrack[] {
    return list.map(track => describeTVAudioTrack({
        codec: mkvAudioCodec(track.codecId),
        channels: track.channels,
        language: track.language,
        title: track.title,
        default: track.default,
    }))
}

/**
 * The audio tracks the web player lists (WebVideoPlayer.getAudioTracks): the
 * browser's tracks, ids from 1, matched with the file's for codec and support.
 */
function webPlayerTracks(browser: Array<BrowserAudioTrackInfo & { enabled: boolean }>, known: TVAudioTrack[]): AudioSelectionTrack[] {
    const mapping = matchAudioTracks(browser, known)
    return browser.map((track, i) => {
        const file = mapping[i] === null ? undefined : known[mapping[i]!]
        return {
            id: i + 1,
            title: audioTrackTitle(track.label || undefined, file),
            language: track.language || file?.language,
            selected: track.enabled,
            unplayable: file?.support === "broken" || undefined,
        }
    })
}

/**
 * A playback as use-mpv-player.ts runs it: every tracks event (and every
 * change of the preferences or of readiness) asks the auto-select, and a
 * choice switches the player's track, which the next event reports.
 */
function playback(prefs = JAPANESE) {
    const select = createAudioAutoSelect()
    let current = { ...prefs }
    let enabled: number | null = null
    let ready = false
    let list: AudioSelectionTrack[] = []
    const switches: number[] = []
    const run = () => {
        const choice = select.decide(list, current, ready)
        if (choice === null) return
        switches.push(choice)
        enabled = choice
        list = list.map(track => ({ ...track, selected: track.id === choice }))
    }
    return {
        switches,
        /** The player reports its tracks (the selection it reports wins until something switches). */
        tracks(next: AudioSelectionTrack[], subtitles = 0) {
            list = enabled === null ? next : next.map(track => ({ ...track, selected: track.id === enabled }))
            // The hook's effect runs once any track (audio or subtitle) is known.
            if (list.length > 0 || subtitles > 0) run()
        },
        ready() {
            ready = true
            run()
        },
        prefs(next: typeof prefs) {
            current = { ...next }
            run()
        },
        /** The viewer picks a track in the player. */
        choose(id: number) {
            select.userChose()
            enabled = id
            list = list.map(track => ({ ...track, selected: track.id === id }))
        },
        playing: () => list.find(track => track.selected)?.id ?? null,
    }
}

// One Piece S22E043 (CR WEBRip DUAL): English E-AC-3 first and default, Japanese AAC second.
const DUAL = fileTracks(
    { codecId: "A_EAC3", channels: 2, language: "en", default: true },
    { codecId: "A_AAC", channels: 2, language: "ja" },
)
const DUAL_SUBTITLES = 6

test("DUAL release: Japanese is picked although English is first and flagged default", () => {
    const browser = [
        { label: "", language: "en", enabled: true },
        { label: "", language: "ja", enabled: false },
    ]
    assert.equal(chooseAudioTrack(webPlayerTracks(browser, DUAL), JAPANESE), 2)
})

test("DUAL release, direct play: the subtitle tracks are listed before any audio track", () => {
    // WebVideoPlayer.load() lists the MKV's subtitle tracks (streamed) and reports
    // tracks before the <video> has its metadata: no audio track yet. The audio
    // tracks follow with loadedmetadata, English enabled (the file's default).
    const p = playback()
    p.tracks([], DUAL_SUBTITLES)
    assert.equal(p.playing(), null)
    p.tracks(webPlayerTracks([
        { label: "", language: "en", enabled: true },
        { label: "", language: "ja", enabled: false },
    ], DUAL), DUAL_SUBTITLES)
    assert.equal(p.playing(), 2, "Japanese must be playing")
    assert.deepEqual(p.switches, [2])
})

test("DUAL release: audio tracks added one at a time (addtrack) still end on Japanese", () => {
    const p = playback()
    p.tracks(webPlayerTracks([{ label: "", language: "en", enabled: true }], DUAL), DUAL_SUBTITLES)
    assert.equal(p.playing(), 1, "only English is known yet")
    p.tracks(webPlayerTracks([
        { label: "", language: "en", enabled: true },
        { label: "", language: "ja", enabled: false },
    ], DUAL), DUAL_SUBTITLES)
    assert.equal(p.playing(), 2)
})

test("DUAL release: languages the browser reports late are used once known", () => {
    // The browser may list the tracks before it has read their language: no
    // language, no label, and two tracks for a file with two (file order).
    const p = playback()
    const untagged = fileTracks(
        { codecId: "A_EAC3", channels: 2, default: true },
        { codecId: "A_AAC", channels: 2 },
    )
    p.tracks(webPlayerTracks([
        { label: "", language: "", enabled: true },
        { label: "", language: "", enabled: false },
    ], untagged), DUAL_SUBTITLES)
    assert.equal(p.playing(), 1, "no language known: nothing to choose")
    p.tracks(webPlayerTracks([
        { label: "", language: "en", enabled: true },
        { label: "", language: "ja", enabled: false },
    ], untagged), DUAL_SUBTITLES)
    assert.equal(p.playing(), 2)
})

test("a switch the player ignored before it was ready is made again once it is ready", () => {
    const select = createAudioAutoSelect()
    const list = webPlayerTracks([
        { label: "", language: "en", enabled: true },
        { label: "", language: "ja", enabled: false },
    ], DUAL)
    assert.equal(select.decide(list, JAPANESE, false), 2)
    // The TV kept English (the same list again): no repeated switching...
    assert.equal(select.decide(list, JAPANESE, false), null)
    // ...but once playback is ready the choice is made again.
    assert.equal(select.decide(list, JAPANESE, true), 2)
    assert.equal(select.decide(list, JAPANESE, true), null)
})

test("the profile's preferences arriving after the tracks are applied", () => {
    // The device still has another profile's (or the app's) value when the
    // episode starts; the profile sync finishes later.
    const p = playback({ preferredAudioLanguages: "eng, en, english" })
    p.tracks(webPlayerTracks([
        { label: "", language: "en", enabled: true },
        { label: "", language: "ja", enabled: false },
    ], DUAL), DUAL_SUBTITLES)
    assert.equal(p.playing(), 1)
    p.prefs(JAPANESE)
    assert.equal(p.playing(), 2)

    // Empty preferences first (nothing synced yet), then Japanese.
    const q = playback({ preferredAudioLanguages: "" })
    q.tracks(webPlayerTracks([
        { label: "", language: "en", enabled: true },
        { label: "", language: "ja", enabled: false },
    ], DUAL), DUAL_SUBTITLES)
    q.ready()
    assert.equal(q.playing(), 1)
    q.prefs(JAPANESE)
    assert.equal(q.playing(), 2)
})

test("a track the viewer picked is kept for the rest of the episode", () => {
    const p = playback()
    const both = webPlayerTracks([
        { label: "", language: "en", enabled: true },
        { label: "", language: "ja", enabled: false },
    ], DUAL)
    p.tracks(both, DUAL_SUBTITLES)
    assert.equal(p.playing(), 2)
    p.choose(1)
    p.tracks(both.map(track => ({ ...track, selected: track.id === 1 })), DUAL_SUBTITLES)
    p.ready()
    p.prefs({ preferredAudioLanguages: "ja, jpn" })
    assert.equal(p.playing(), 1, "English, as the viewer chose")
    assert.deepEqual(p.switches, [2])
})

test("the viewer's choice before the tracks were complete is kept too", () => {
    const p = playback()
    p.tracks(webPlayerTracks([{ label: "", language: "en", enabled: true }], DUAL))
    p.choose(1)
    p.tracks(webPlayerTracks([
        { label: "", language: "en", enabled: true },
        { label: "", language: "ja", enabled: false },
    ], DUAL))
    p.ready()
    assert.equal(p.playing(), 1)
    assert.deepEqual(p.switches, [])
})

test("a new source or URL chooses again (and forgets the viewer's choice)", () => {
    const select = createAudioAutoSelect()
    const list = webPlayerTracks([
        { label: "", language: "en", enabled: true },
        { label: "", language: "ja", enabled: false },
    ], DUAL)
    select.userChose()
    assert.equal(select.decide(list, JAPANESE, true), null)
    select.reset()
    assert.equal(select.decide(list, JAPANESE, false), 2)
})

test("no Japanese track: the track the player started on stays", () => {
    const p = playback()
    const noJapanese = fileTracks(
        { codecId: "A_EAC3", channels: 6, language: "en", default: true },
        { codecId: "A_AAC", channels: 2, language: "es" },
    )
    p.tracks([], 3)
    p.tracks(webPlayerTracks([
        { label: "", language: "en", enabled: true },
        { label: "", language: "es", enabled: false },
    ], noJapanese), 3)
    p.ready()
    assert.equal(p.playing(), 1)
    assert.deepEqual(p.switches, [])
    // A later preferred language in the list is used when the first isn't there.
    assert.equal(chooseAudioTrack(webPlayerTracks([
        { label: "", language: "en", enabled: true },
        { label: "", language: "es", enabled: false },
    ], noJapanese), { preferredAudioLanguages: "jpn, ja, spa" }), 2)
})

test("Bleach (Disney+): Japanese is picked out of five audio tracks", () => {
    // audio="es:aac, en:aac, fr:aac, ja:aac, pt:aac", Spanish first and default.
    const bleach = fileTracks(
        { codecId: "A_AAC", channels: 2, language: "es", default: true },
        { codecId: "A_AAC", channels: 2, language: "en" },
        { codecId: "A_AAC", channels: 2, language: "fr" },
        { codecId: "A_AAC", channels: 2, language: "ja" },
        { codecId: "A_AAC", channels: 2, language: "pt" },
    )
    const p = playback()
    p.tracks([], 8)
    p.tracks(webPlayerTracks([
        { label: "", language: "es", enabled: true },
        { label: "", language: "en", enabled: false },
        { label: "", language: "fr", enabled: false },
        { label: "", language: "ja", enabled: false },
        { label: "", language: "pt", enabled: false },
    ], bleach), 8)
    p.ready()
    assert.equal(p.playing(), 4)
    assert.deepEqual(p.switches, [4])
})

test("a Japanese track the TV plays no sound for is skipped", () => {
    // FLAC with more than two channels is silent on LG TVs (tv-audio.ts).
    const known = fileTracks(
        { codecId: "A_FLAC", channels: 6, language: "ja" },
        { codecId: "A_AAC", channels: 2, language: "ja", default: true },
        { codecId: "A_AAC", channels: 2, language: "en" },
    )
    const list = webPlayerTracks([
        { label: "", language: "ja", enabled: false },
        { label: "", language: "ja", enabled: true },
        { label: "", language: "en", enabled: false },
    ], known)
    assert.equal(list[0].unplayable, true)
    assert.equal(chooseAudioTrack(list, JAPANESE), null, "already on the playable Japanese track")
    assert.equal(chooseAudioTrack(list.map(track => ({ ...track, selected: track.id === 3 })), JAPANESE), 2)
})

test("audio matching: every way the Japanese preference and track can be written", () => {
    for (const language of ["ja", "jpn", "JA", "ja-JP", "Japanese"]) {
        const list = [{ id: 1, language: "en" }, { id: 2, language }]
        assert.equal(findPreferredTrack(list, JAPANESE.preferredAudioLanguages), 2, language)
    }
    // Only the track's name says it.
    assert.equal(findPreferredTrack([{ id: 1, language: "en" }, { id: 2, title: "Japanese · AAC 2.0" }], JAPANESE.preferredAudioLanguages), 2)
    // "jp" is not an ISO code but people write it; a lone "jp" still works.
    assert.equal(findPreferredTrack([{ id: 1, language: "en" }, { id: 2, language: "ja" }], "jp"), 2)
    // A region in the audio preference only orders the choice; it never rules the language out.
    assert.equal(chooseAudioTrack([{ id: 1, language: "en", selected: true }, { id: 2, language: "jpn" }], { preferredAudioLanguages: "ja-JP" }), 2)
})

test("audio matching: forced or signs-like names don't rule an audio track out", () => {
    // Forced and signs & songs are subtitle notions; an audio track named so is still audio.
    const list: AudioSelectionTrack[] = [
        { id: 1, language: "en", selected: true },
        { id: 2, language: "ja", title: "Japanese (Forced narration)", forced: true },
    ]
    assert.equal(chooseAudioTrack(list, JAPANESE), 2)
})
