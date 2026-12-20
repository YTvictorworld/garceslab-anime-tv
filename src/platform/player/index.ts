// The video player as the app uses it (refactor step T-08 g): the one place that imports the
// native module `expo-mpv-player` (modules/expo-mpv-player: libmpv on phones and Android TV /
// tvOS, the HTML5 <video> player of MpvPlayerView.web.tsx on webOS and Tizen). The app imports
// `@/platform/player` instead, so a new platform only needs another adapter here.
// ESLint's layers/native-modules rule keeps the module's direct imports out of app/ and src/.
//
// Metro still picks the module's platform files (.web.ts on webOS), since this only re-exports.
export { MpvPlayerModule, MpvPlayerView } from "expo-mpv-player"
export type {
    AudioTrack,
    MpvChapter,
    MpvExternalSubtitle,
    MpvFontData,
    MpvMediaEvent,
    MpvMediaInfoSummary,
    MpvPlayerViewProps,
    MpvPlayerViewRef,
    MpvSourceAudioTrack,
    MpvStartHold,
    MpvStartHoldRelease,
    MpvStreamedSubtitleLine,
    MpvStreamedSubtitles,
    MpvStreamedSubtitleTrack,
    MpvSubtitleImage,
    MpvVideoOutput,
    MpvVideoSource,
    NowPlayingMetadata,
    OnErrorEventPayload,
    OnLoadEventPayload,
    OnPictureInPictureChangeEventPayload,
    OnPlaybackStateChangePayload,
    OnProgressEventPayload,
    SubtitleHorizontalAlignment,
    SubtitleTrack,
    SubtitleVerticalAlignment,
    TechnicalInfo,
} from "expo-mpv-player"
