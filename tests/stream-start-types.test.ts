import assert from "node:assert/strict"
import test from "node:test"
import type { SearchTorrent_Variables } from "../src/api/generated/endpoint.types.ts"
import type {
    AL_BaseAnime,
    Anime_AutoSelectProfile,
    Anime_Entry,
    DebridClient_FilePreview,
    Habari_Metadata,
    HibikeTorrent_AnimeTorrent,
    Torrent_SearchData,
    Torrentstream_FilePreview,
} from "../src/api/generated/types.ts"
import type { AutoSelectProfile, AutoSelectSearchData, AutoSelectSearchVariables } from "../src/features/stream-start/domain/auto-select-ranking.ts"
import type {
    DebridFilePreview,
    Release,
    ReleaseMedia,
    ReleaseNameInfo,
    TorrentFilePreview,
} from "../src/features/stream-start/domain/release-types.ts"
import type { MissingEpisodesEntry } from "../src/features/stream-start/domain/torrent-stream-picker-utils.ts"

// The stream start's rules declare their own copies of the server's types (domain/ doesn't
// import the generated API). `npm run typecheck` checks this file: the server's data still fits
// them, and what the rules build for a search still fits the server's request.
test("the server's types fit the stream start's own copies", () => {
    const fits = <Own>(value: Own) => value
    const torrent = {} as HibikeTorrent_AnimeTorrent
    fits<Release>(torrent)
    fits<ReleaseNameInfo>({} as Habari_Metadata)
    fits<ReleaseMedia>({} as AL_BaseAnime)
    fits<TorrentFilePreview>({} as Torrentstream_FilePreview)
    fits<DebridFilePreview>({} as DebridClient_FilePreview)
    fits<AutoSelectProfile>({} as Anime_AutoSelectProfile)
    fits<AutoSelectSearchData<HibikeTorrent_AnimeTorrent>>({} as Torrent_SearchData)
    fits<MissingEpisodesEntry>({} as Anime_Entry)
    fits<SearchTorrent_Variables>({} as AutoSelectSearchVariables<AL_BaseAnime>)
    assert.ok(true)
})
