// Nakama (watch together) is parked in Garceslab Anime (see ../README.md). These are the
// interface and types a future implementation has to meet; nothing implements them today.

/** A Nakama message the server relays between peers. */
export type NakamaMessage = {
    messageType: string
    payload: unknown
    /** The peer to send it to; every peer when absent. */
    peerId?: string
}

/** The server's answer to a Nakama request. */
export type NakamaMessageResponse = { success: boolean; message: string }

/** A video the host plays for everyone. */
export type NakamaVideo = {
    path: string
    mediaId: number
    anidbEpisode: string
    clientId: string
    forcePlaybackMethod?: string
}

/** A watch party's settings (the server's Nakama_WatchPartySessionSettings). */
export type WatchPartySettings = Record<string, unknown>

/** What watching together needs from the server. */
export interface WatchTogether {
    sendMessage(message: NakamaMessage): Promise<NakamaMessageResponse>
    reconnectToHost(): Promise<NakamaMessageResponse>
    removeStaleConnections(): Promise<NakamaMessageResponse>
    playVideo(video: NakamaVideo): Promise<boolean>
    createWatchParty(settings?: WatchPartySettings): Promise<void>
    joinWatchParty(clientId: string): Promise<NakamaMessageResponse>
    leaveWatchParty(): Promise<NakamaMessageResponse>
    sendChatMessage(message: string): Promise<boolean>
    createAndJoinRoom(): Promise<boolean>
    disconnectFromRoom(): Promise<boolean>
    roomsAvailable(): Promise<boolean>
}
