/**
 * Direct play's own copies of the outside types the MKV reader produces, so
 * domain/ imports neither the server's generated types nor the video
 * player's contract. They copy every field (required and optional) of:
 *
 * - the server's MKVParser_Metadata and its parts: the file's tracks in the
 *   shape the server's direct stream reports, which toMkvMetadata builds
 *   from the TV's own read of the file;
 * - the video player's MpvStreamedSubtitleLine and MpvSubtitleImage: the
 *   subtitle lines handed to the player.
 *
 * tests/direct-play-types.test.ts makes `npm run typecheck` check that each
 * copy and the original fit each other both ways, so no conversion is
 * needed at the boundary and a change on either side fails the typecheck.
 */

export type MkvTrackType = "video" | "audio" | "subtitle" | "logo" | "buttons" | "complex" | "unknown"

export type MkvVideoTrackInfo = {
    PixelWidth: number
    PixelHeight: number
}

export type MkvAudioTrackInfo = {
    SamplingFrequency: number
    Channels: number
    BitDepth: number
}

export type MkvTrackInfo = {
    number: number
    uid: number
    type: MkvTrackType
    codecID: string
    name?: string
    language?: string
    languageIETF?: string
    default: boolean
    forced: boolean
    enabled: boolean
    codecPrivate?: string
    video?: MkvVideoTrackInfo
    audio?: MkvAudioTrackInfo
}

export type MkvChapterInfo = {
    uid: number
    start: number
    end?: number
    text?: string
    languages?: Array<string>
    languagesIETF?: Array<string>
}

export type MkvAttachmentType = "font" | "subtitle" | "other"

export type MkvAttachmentInfo = {
    uid: number
    filename: string
    mimetype: string
    size: number
    description?: string
    type?: MkvAttachmentType
}

/** The file's metadata in the server's direct-stream shape (seconds; the Info's timecode scale). */
export type MkvMetadata = {
    title?: string
    duration: number
    timecodeScale: number
    muxingApp?: string
    writingApp?: string
    tracks?: Array<MkvTrackInfo>
    videoTracks?: Array<MkvTrackInfo>
    audioTracks?: Array<MkvTrackInfo>
    subtitleTracks?: Array<MkvTrackInfo>
    chapters?: Array<MkvChapterInfo>
    attachments?: Array<MkvAttachmentInfo>
    mimeCodec?: string
}

/** A bitmap subtitle placed on the video's own pixel grid (`canvasWidth` × `canvasHeight`). */
export type SubtitleImage = {
    /** A data: URL. */
    src: string
    x: number
    y: number
    width: number
    height: number
    canvasWidth: number
    canvasHeight: number
    /** The part of the image shown at (x, y), when the stream crops it. */
    crop?: { x: number; y: number; width: number; height: number }
}

/** One subtitle line for the player's streamed subtitle tracks. */
export type StreamedSubtitleLine = {
    trackNumber: number
    /** Seconds. */
    start: number
    end: number
    /** ASS dialogue text, override tags included. */
    text: string
    style?: string
    /** The rest of an ASS packet, which libass reads along with the text and style. */
    ass?: { layer?: string; name?: string; marginL?: string; marginR?: string; marginV?: string; effect?: string }
    /** An image subtitle (PGS, which the server decodes) instead of text. */
    image?: SubtitleImage
}
