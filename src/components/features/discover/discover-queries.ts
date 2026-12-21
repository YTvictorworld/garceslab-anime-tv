import { AL_BaseAnime, AL_ListRecentAnime_Page_AiringSchedules } from "@/api/generated/types"
import { useAnilistListAnime, useAnilistListMissedSequels, useAnilistListRecentAiringAnime } from "@/api/hooks/anilist.hooks"
import { useAnilistListManga } from "@/api/hooks/manga.hooks"
import { getCurrentSeason, getPreviousSeason } from "@/features/discover"
import React from "react"

///////////////////////////////////////////////////////////////////////////////
// Discover queries
///////////////////////////////////////////////////////////////////////////////

export function useDiscoverTrendingAnime(enabled: boolean = true, genres?: string[], options?: { muteError?: boolean }) {
    return useAnilistListAnime({
        page: 1,
        perPage: 20,
        sort: ["TRENDING_DESC"],
        genres: genres && genres.length > 0 ? genres : undefined,
    }, enabled, options)
}

export function getRecentAnime(schedules: AL_ListRecentAnime_Page_AiringSchedules[] | undefined): AL_BaseAnime[] {
    if (!schedules) return []

    const seen = new Set<number>()
    const media: AL_BaseAnime[] = []

    for (const item of [...schedules].sort((a, b) => b.airingAt - a.airingAt)) {
        const anime = item.media
        if (!anime || seen.has(anime.id) || anime.isAdult || anime.format === "TV_SHORT") continue
        seen.add(anime.id)
        media.push(anime)
    }

    return media
}


export function useDiscoverRecentlyAired(enabled: boolean = true) {
    const [now] = React.useState(() => Math.floor(Date.now() / 1000))
    const query = useAnilistListRecentAiringAnime({
        page: 1,
        perPage: 50,
        airingAt_greater: now - (14 * 24 * 60 * 60),
        airingAt_lesser: now,
        notYetAired: false,
        sort: ["TIME_DESC"],
    }, enabled)
    const media = React.useMemo(() => getRecentAnime(query.data?.Page?.airingSchedules),
        [query.data?.Page?.airingSchedules])

    return { ...query, media }
}

export function useDiscoverCurrentSeasonAnime(enabled: boolean = true) {
    const { season, year } = getCurrentSeason()
    return useAnilistListAnime({
        page: 1,
        perPage: 20,
        sort: ["SCORE_DESC"],
        season,
        seasonYear: year,
    }, enabled)
}

export function useDiscoverPastSeasonAnime(enabled: boolean = true) {
    const { season, year } = getPreviousSeason()
    return useAnilistListAnime({
        page: 1,
        perPage: 20,
        sort: ["SCORE_DESC"],
        season,
        seasonYear: year,
    }, enabled)
}

export function useDiscoverUpcomingAnime(enabled: boolean = true) {
    return useAnilistListAnime({
        page: 1,
        perPage: 20,
        sort: ["TRENDING_DESC"],
        status: ["NOT_YET_RELEASED"],
    }, enabled)
}

export function useDiscoverTrendingMovies(enabled: boolean = true) {
    return useAnilistListAnime({
        page: 1,
        perPage: 20,
        format: "MOVIE",
        sort: ["TRENDING_DESC"],
        status: ["RELEASING", "FINISHED"],
    }, enabled)
}

export function useDiscoverMissedSequels(enabled: boolean = true) {
    return useAnilistListMissedSequels(enabled)
}

///////////////////////////////////////////////////////////////////////////////
// Manga queries, one per country of origin
///////////////////////////////////////////////////////////////////////////////

export function useDiscoverTrendingManga(country: string, enabled: boolean = true) {
    return useAnilistListManga({
        page: 1,
        perPage: 20,
        sort: ["TRENDING_DESC"],
        countryOfOrigin: country,
    }, enabled)
}
