import type { MpvMediaEvent, MpvStreamedSubtitles } from "@/platform/player"

// The session type lives apart from direct-stream.ts so kept-direct-stream.ts can use it
// without importing direct-stream.ts, which imports kept-direct-stream.ts (no import cycle).

export type DirectStreamSession = {
    playbackId: string
    streamedSubtitles: MpvStreamedSubtitles
    onMediaEvent: (event: MpvMediaEvent) => void
    /** Seconds into the episode at the player's last event. */
    position: () => number
    /** The player reached the end of the episode. */
    ended: () => boolean
    /**
     * A player shows the stream again after one left it (webOS keeps it
     * running, see kept-direct-stream.ts): tells the server, and has it read
     * the subtitles again from where the new player starts.
     */
    reattach: () => void
    /**
     * The player closed but the stream keeps running (webOS): gives up the
     * server's player slot. The server follows one player and ignores every
     * other device while that one stays connected, so a phone or another TV
     * would get no subtitles and no progress while this TV shows a menu.
     */
    release: () => void
    /** Tells the server the player is gone, which ends the stream. */
    terminate: () => void
    /** Stops following the stream without telling the server, which already ended it. */
    forget: () => void
}
