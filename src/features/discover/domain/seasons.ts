// Discover's seasons: which AniList season it is now and which one came before (the shelves
// "Top of <season>" and "Best of <season>"). Moved from discover-queries.ts unchanged.
import type { DiscoverSeason } from "./discover-anime.ts"

/**
 * Returns the current AniList season and year based on the current month.
 */
export function getCurrentSeason(): { season: DiscoverSeason; year: number } {
    const month = new Date().getMonth() + 1
    const year = new Date().getFullYear()
    let season: DiscoverSeason = "WINTER"
    if (month >= 4 && month <= 6) season = "SPRING"
    else if (month >= 7 && month <= 9) season = "SUMMER"
    else if (month >= 10 && month <= 12) season = "FALL"
    return { season, year }
}

/**
 * Returns the previous season and its corresponding year.
 */
export function getPreviousSeason(): { season: DiscoverSeason; year: number } {
    const { season, year } = getCurrentSeason()
    const map: Record<DiscoverSeason, { season: DiscoverSeason; yearOffset: number }> = {
        WINTER: { season: "FALL", yearOffset: -1 },
        SPRING: { season: "WINTER", yearOffset: 0 },
        SUMMER: { season: "SPRING", yearOffset: 0 },
        FALL: { season: "SUMMER", yearOffset: 0 },
    }
    const prev = map[season]
    return { season: prev.season, year: year + prev.yearOffset }
}

export function getCurrentSeasonLabel(): string {
    const { season, year } = getCurrentSeason()
    return `${season.charAt(0)}${season.slice(1).toLowerCase()} ${year}`
}

export function getPreviousSeasonLabel(): string {
    const { season, year } = getPreviousSeason()
    return `${season.charAt(0)}${season.slice(1).toLowerCase()} ${year}`
}
