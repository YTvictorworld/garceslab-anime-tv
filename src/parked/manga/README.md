# Manga: parked

Parked in Garceslab Anime on 2026-12-20 (refactor step T-11, decided on 2026-12-09; TV issue
#106, server #141). The old code is deleted; this folder keeps what a future implementation has
to meet. It is planned as one of the first features to come back after the refactor (plan §8.8).

## What it did

The phone app read manga from the server's manga module: a Manga tab with the manga library,
the manga page (chapters by source, info, downloaded chapters, manual match to a source), the
reader (paged and long strip, zoom, settings), the unread chapter badge on manga cards, and
chapter downloads for reading without a connection (with its queue). The TV never had manga:
its navigation bar has no Manga tab and the anime page leaves manga out of its relations.

## What is kept

- `contracts/index.ts`: the `MangaReader` and `MangaChapterDownloads` interfaces and their types.
- **Browsing manga titles on the phone** (AniList data, not the manga module): My Lists' manga
  lists, Discover's manga shelves, search by manga and manga cards (without the unread badge),
  through the AniList lists left in `src/api/hooks/manga.hooks.ts`. Opening a manga shows "Manga
  isn't available" (`app/(app)/entry/manga/[id]/index.tsx`, `NotAvailableScreen`).
- The anime list loader still reads the AniList manga list (`src/api/loaders/collection.loaders.ts`),
  as before, for those phone lists; the TV is unchanged.
- The phone's chapter downloads (`src/lib/downloads/manga-download-*`, `use-manga-downloads.ts`)
  are parked with downloads (`src/parked/downloads`).
- The server's generated types (`src/api/generated`), unchanged.

## TODO to bring it back

1. Decide where manga comes from (a source or an extension) on the server (server #141).
2. Create `src/features/manga/`: `application/ports.ts` implementing `MangaReader`, its
   `infrastructure/` on `@/api`, a provider in `src/composition/providers/`.
3. Design a reader for the TV remote (paged, D-pad), and decide whether the TV gets a Manga tab.
4. Bring back the manga page and the unread badge (chapter numbers per source).
5. Chapter downloads come back with downloads (`src/parked/downloads`).
6. Replace the "not available" route and delete this folder.

## The old code

Git tag [`before-parking`](https://github.com/YTvictorworld/garceslab-anime-tv/tree/before-parking), and the last commit that had it,
[`58a1702`](https://github.com/YTvictorworld/garceslab-anime-tv/tree/58a1702):

- `src/components/features/manga/` ([at the tag](https://github.com/YTvictorworld/garceslab-anime-tv/tree/before-parking/src/components/features/manga), [last version](https://github.com/YTvictorworld/garceslab-anime-tv/tree/58a1702/src/components/features/manga))
- `app/(app)/(tabs)/(manga)/` ([at the tag](https://github.com/YTvictorworld/garceslab-anime-tv/tree/before-parking/app/%28app%29/%28tabs%29/%28manga%29), [last version](https://github.com/YTvictorworld/garceslab-anime-tv/tree/58a1702/app/%28app%29/%28tabs%29/%28manga%29))
- `app/(app)/entry/manga/[id]/index.tsx` ([at the tag](https://github.com/YTvictorworld/garceslab-anime-tv/tree/before-parking/app/%28app%29/entry/manga/%5Bid%5D/index.tsx), [last version](https://github.com/YTvictorworld/garceslab-anime-tv/tree/58a1702/app/%28app%29/entry/manga/%5Bid%5D/index.tsx))
- `app/(app)/(media)/manga-reader.tsx` ([at the tag](https://github.com/YTvictorworld/garceslab-anime-tv/tree/before-parking/app/%28app%29/%28media%29/manga-reader.tsx), [last version](https://github.com/YTvictorworld/garceslab-anime-tv/tree/58a1702/app/%28app%29/%28media%29/manga-reader.tsx))
- `app/(app)/(media)/manga-downloads.tsx` ([at the tag](https://github.com/YTvictorworld/garceslab-anime-tv/tree/before-parking/app/%28app%29/%28media%29/manga-downloads.tsx), [last version](https://github.com/YTvictorworld/garceslab-anime-tv/tree/58a1702/app/%28app%29/%28media%29/manga-downloads.tsx))
- `app/(app)/(media)/manga-download-queue.tsx` ([at the tag](https://github.com/YTvictorworld/garceslab-anime-tv/tree/before-parking/app/%28app%29/%28media%29/manga-download-queue.tsx), [last version](https://github.com/YTvictorworld/garceslab-anime-tv/tree/58a1702/app/%28app%29/%28media%29/manga-download-queue.tsx))
- `src/hooks/use-manga-chapters.ts` ([at the tag](https://github.com/YTvictorworld/garceslab-anime-tv/tree/before-parking/src/hooks/use-manga-chapters.ts), [last version](https://github.com/YTvictorworld/garceslab-anime-tv/tree/58a1702/src/hooks/use-manga-chapters.ts))
- `src/hooks/use-manga-library-collection.ts` ([at the tag](https://github.com/YTvictorworld/garceslab-anime-tv/tree/before-parking/src/hooks/use-manga-library-collection.ts), [last version](https://github.com/YTvictorworld/garceslab-anime-tv/tree/58a1702/src/hooks/use-manga-library-collection.ts))
- `src/api/hooks/manga_download.hooks.ts` ([at the tag](https://github.com/YTvictorworld/garceslab-anime-tv/tree/before-parking/src/api/hooks/manga_download.hooks.ts), [last version](https://github.com/YTvictorworld/garceslab-anime-tv/tree/58a1702/src/api/hooks/manga_download.hooks.ts))
- `src/api/hooks/manga.hooks.ts` ([at the tag](https://github.com/YTvictorworld/garceslab-anime-tv/tree/before-parking/src/api/hooks/manga.hooks.ts), [last version](https://github.com/YTvictorworld/garceslab-anime-tv/tree/58a1702/src/api/hooks/manga.hooks.ts))
  (the manga module's hooks: entry, chapters, pages, progress, mappings, latest chapters)
- The unread badge in `src/components/features/media/media-entry-card.tsx`, the manga sorting in
  `src/lib/utils/filtering.ts` and the Manga Downloads row of the phone's Profile tab
  (`src/components/features/profile/mobile-profile-screen.tsx`) at the same commit.
