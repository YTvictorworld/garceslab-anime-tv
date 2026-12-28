import assert from "node:assert/strict"
import test from "node:test"
import type {
    DebridCancelStream_Variables,
    DebridGetTorrentFilePreviews_Variables,
    DebridStartStream_Variables,
    SearchTorrent_Variables,
} from "../src/api/generated/endpoint.types.ts"
import type {
    AL_BaseAnime,
    Anime_Entry,
    Anime_EntryDownloadInfo,
    Anime_EntryListData,
    Anime_Episode,
    Anime_EpisodeCollection,
    Anime_EpisodeMetadata,
    ExtensionRepo_AnimeTorrentProviderExtensionItem,
    HibikeTorrent_AnimeTorrent,
    HibikeTorrent_BatchEpisodeFiles,
    Torrent_SearchData,
} from "../src/api/generated/types.ts"
import type {
    BatchEpisodeFiles,
    DebridCancelVariables,
    DebridFilePreviewsVariables,
    DebridStartVariables,
    StreamEntry,
    StreamEntryDownloadInfo,
    StreamEntryListData,
    StreamEpisode,
    StreamEpisodeCollection,
    StreamEpisodeMetadata,
    StreamMedia,
    StreamTorrent,
    TorrentProvider,
    TorrentSearchData,
    TorrentSearchVariables,
} from "../src/features/stream-start/domain/stream-types.ts"

// The stream start's own copies of the server's objects (domain/stream-types.ts) must fit the
// server's types both ways: the server's data is handed in, and the same objects go back to the
// server (start a stream with this release) or to code that takes the server's types (the
// episode cards). `npm run typecheck` checks this file.
test("the stream start's own types and the server's fit each other both ways", () => {
    const fits = <Target>(value: Target) => value
    // Server -> the feature.
    fits<StreamMedia>({} as AL_BaseAnime)
    fits<StreamEpisodeMetadata>({} as Anime_EpisodeMetadata)
    fits<StreamEpisode>({} as Anime_Episode)
    fits<StreamEntryListData>({} as Anime_EntryListData)
    fits<StreamEntryDownloadInfo>({} as Anime_EntryDownloadInfo)
    fits<StreamEntry>({} as Anime_Entry)
    fits<StreamEpisodeCollection>({} as Anime_EpisodeCollection)
    fits<StreamTorrent>({} as HibikeTorrent_AnimeTorrent)
    fits<TorrentProvider>({} as ExtensionRepo_AnimeTorrentProviderExtensionItem)
    fits<TorrentSearchData>({} as Torrent_SearchData)
    fits<BatchEpisodeFiles>({} as HibikeTorrent_BatchEpisodeFiles)
    // The feature -> the server.
    fits<AL_BaseAnime>({} as StreamMedia)
    fits<Anime_EpisodeMetadata>({} as StreamEpisodeMetadata)
    fits<Anime_Episode>({} as StreamEpisode)
    fits<Anime_EntryListData>({} as StreamEntryListData)
    fits<Anime_EntryDownloadInfo>({} as StreamEntryDownloadInfo)
    fits<Anime_Entry>({} as StreamEntry)
    fits<Anime_EpisodeCollection>({} as StreamEpisodeCollection)
    fits<HibikeTorrent_AnimeTorrent>({} as StreamTorrent)
    fits<ExtensionRepo_AnimeTorrentProviderExtensionItem>({} as TorrentProvider)
    fits<HibikeTorrent_BatchEpisodeFiles>({} as BatchEpisodeFiles)
    fits<SearchTorrent_Variables>({} as TorrentSearchVariables)
    fits<Partial<DebridGetTorrentFilePreviews_Variables>>({} as DebridFilePreviewsVariables)
    // The start goes beyond the generated type (#100): the "browser" playback type and the TV's
    // capability profile, which the generated types don't have yet; the rest fits both ways.
    fits<DebridStartStream_Variables>({} as Omit<DebridStartVariables, "playbackType" | "clientProfile" | "audioTrack" | "quality" | "originalStalled"> & Pick<DebridStartStream_Variables, "playbackType">)
    fits<DebridStartVariables>({} as DebridStartStream_Variables)
    fits<DebridCancelStream_Variables>({} as DebridCancelVariables)
    assert.ok(true)
})
