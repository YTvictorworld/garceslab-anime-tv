import assert from "node:assert/strict"
import test from "node:test"
import type { MKVParser_Metadata, MKVParser_TrackInfo } from "../src/api/generated/types.ts"
import type { MpvStreamedSubtitleLine, MpvSubtitleImage } from "../modules/expo-mpv-player/src/MpvPlayer.types.ts"
import type { MobilePlaybackSource } from "../src/lib/player/types.ts"
import type { DirectPlaySource } from "../src/features/direct-play/domain/direct-play-source.ts"
import type { MkvMetadata, MkvTrackInfo, StreamedSubtitleLine, SubtitleImage } from "../src/features/direct-play/domain/mkv/mkv-types.ts"

// Direct play's own copies of the server's MKV metadata and of the video player's subtitle line
// (domain/mkv/mkv-types.ts) must fit the originals both ways: the MKV reader's metadata goes to
// code that takes the server's type (the stream's codec checks), and its lines go to the player.
// `npm run typecheck` checks this file.
test("direct play's own MKV and subtitle types and the originals fit each other both ways", () => {
    const fits = <Target>(value: Target) => value
    fits<MkvMetadata>({} as MKVParser_Metadata)
    fits<MkvTrackInfo>({} as MKVParser_TrackInfo)
    fits<StreamedSubtitleLine>({} as MpvStreamedSubtitleLine)
    fits<SubtitleImage>({} as MpvSubtitleImage)
    fits<MKVParser_Metadata>({} as MkvMetadata)
    fits<MKVParser_TrackInfo>({} as MkvTrackInfo)
    fits<MpvStreamedSubtitleLine>({} as StreamedSubtitleLine)
    fits<MpvSubtitleImage>({} as SubtitleImage)
    assert.ok(true)
})

// The player's playback source is handed to the direct-play session as it is: it must fit direct
// play's own source type (domain/direct-play-source.ts).
test("the player's playback source fits direct play's own source type", () => {
    const fits = <Target>(value: Target) => value
    fits<DirectPlaySource>({} as MobilePlaybackSource)
    assert.ok(true)
})
