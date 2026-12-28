// The automatic Spanish subtitle translation as other code uses it (re-exported
// by ../index.ts): the server's types, the track's number and rules, the
// session that fills the track, and the merge into the player's streamed
// subtitles. Pure (no React, no server), see docs/features/subtitle-translation.md.
export {
    hasTranslatedLinesNear,
    isTranslationRunning,
    parseTranslationStatus,
    shouldShowTranslatedTrack,
    TRANSLATED_TRACK_NUMBER,
    translatedTrackLabel,
    type TranslationLine,
    type TranslationLines,
    type TranslationState,
    type TranslationStatus,
    type TranslationTrackInfo,
} from "../domain/translation-track.ts"
export { TranslatedTrackSession, withTranslatedTrack } from "../domain/translated-track-session.ts"
export { TranslatedTrackSlot } from "../domain/translated-track-slot.ts"
