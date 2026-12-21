// Online streaming is parked in Garceslab Anime (see ../README.md). These are the interface and
// types a future implementation has to meet; nothing implements them today.

/** An online stream provider (extension) the server can search. */
export type OnlineStreamProvider = { id: string; name: string; lang?: string }

/** One episode a provider lists for an anime. */
export type OnlineStreamEpisode = { number: number; title?: string; image?: string; isFiller?: boolean }

/** One playable video of an episode (a server and a quality; HLS or a file). */
export type OnlineVideoSource = {
    server: string
    quality: string
    url: string
    type: "m3u8" | "mp4" | string
    headers?: Record<string, string>
}

/** A subtitle file a provider gives with the episode. */
export type OnlineSubtitle = { url: string; language: string }

/** An episode's sources, as the player needs them. */
export type OnlineEpisodeSources = {
    number: number
    videoSources: OnlineVideoSource[]
    subtitles?: OnlineSubtitle[]
}

/** A provider's search result, for matching an anime to the provider by hand. */
export type OnlineStreamSearchResult = { id: string; title: string; url?: string; subOrDub?: string }

/** What online streaming needs from the server. */
export interface OnlineStreaming {
    listProviders(): Promise<OnlineStreamProvider[]>
    listEpisodes(mediaId: number, provider: string, dubbed: boolean): Promise<OnlineStreamEpisode[]>
    getEpisodeSources(mediaId: number, provider: string, episodeNumber: number, dubbed: boolean): Promise<OnlineEpisodeSources>
    /** Matching an anime to a provider's entry by hand. */
    search(mediaId: number, provider: string, query: string, dubbed: boolean): Promise<OnlineStreamSearchResult[]>
    saveMapping(mediaId: number, provider: string, providerAnimeId: string): Promise<void>
    removeMapping(mediaId: number, provider: string): Promise<void>
    /** Forgets the server's cached episode lists for an anime. */
    emptyCache(mediaId: number): Promise<void>
}
