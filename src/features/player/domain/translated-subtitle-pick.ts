/**
 * Garceslab Anime: when the player switches by itself to the server's
 * translated Spanish track (plan F5 / T-12, docs/features/subtitle-translation.md).
 * Free of React Native so it can be unit tested.
 *
 * The translated track is left out of the usual start-up choice
 * (track-matching.ts): it may have no translated line yet where the episode
 * starts. The player then switches to it once, when:
 * - the profile has automatic translation on;
 * - the viewer hasn't picked a track (or Off) themselves, and subtitles are on;
 * - by the profile's languages, the translation wins over the file's tracks
 *   (Spanish ranks before the language the player started on); the file's
 *   own Spanish tracks don't count, as the server only translates a file
 *   without a full Spanish track (those are signs or forced lines);
 * - it has translated lines (not the dimmed originals) near the position.
 */
import { findPreferredTrack, type MatchableTrack, type SubtitleSelectionPrefs, trackLanguages } from "./track-matching.ts"

export type PickableSubtitleTrack = MatchableTrack & { selected?: boolean; streamNumber?: number }

/** The tracks the usual start-up choice sees: every one but the translated track. */
export function withoutTranslatedTrack<T extends { streamNumber?: number }>(tracks: T[], translatedNumber: number | null | undefined): T[] {
    if (translatedNumber === null || translatedNumber === undefined) return tracks
    return tracks.filter(track => track.streamNumber !== translatedNumber)
}

/** The translated track of the list, by its stream number. */
export function findTranslatedTrack<T extends { streamNumber?: number }>(tracks: T[], translatedNumber: number): T | undefined {
    return tracks.find(track => track.streamNumber === translatedNumber)
}

/** Whether the profile's languages rank the translation before the file's other full tracks. */
export function translationIsPreferred(tracks: PickableSubtitleTrack[], translatedNumber: number, prefs: SubtitleSelectionPrefs): boolean {
    const translated = findTranslatedTrack(tracks, translatedNumber)
    if (!translated) return false
    const others = tracks.filter(track => track !== translated && !trackLanguages(track).includes("es"))
    return findPreferredTrack([...others, translated], prefs.preferredSubtitleLanguages, prefs.ignoredSubtitleLabels) === translated.id
}

/** The track id to switch to now, or null. */
export function translatedTrackToPick(input: {
    tracks: PickableSubtitleTrack[]
    translatedNumber: number
    prefs: SubtitleSelectionPrefs
    /** The profile's automatic translation (the server's `autoTranslate`). */
    autoTranslate: boolean
    /** The viewer picked a track or Off in this playback. */
    userChose: boolean
    /** The player already switched (or decided not to) in this playback. */
    done: boolean
    /** The track has translated lines near the position. */
    linesNear: boolean
}): number | null {
    if (input.done || !input.autoTranslate || input.userChose || !input.prefs.showSubtitles || !input.linesNear) return null
    const translated = findTranslatedTrack(input.tracks, input.translatedNumber)
    if (!translated || translated.selected) return null
    if (!translationIsPreferred(input.tracks, input.translatedNumber, input.prefs)) return null
    return translated.id
}

/** The subtitle list with the translated track named by its live label ("… · 42 %"). */
export function withTranslatedLabel<T extends { streamNumber?: number; title?: string }>(tracks: T[], translatedNumber: number, label: string | null | undefined): T[] {
    if (!label) return tracks
    let changed = false
    const next = tracks.map((track) => {
        if (track.streamNumber !== translatedNumber || track.title === label) return track
        changed = true
        return { ...track, title: label }
    })
    return changed ? next : tracks
}
