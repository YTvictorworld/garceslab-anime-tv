import { useServerStatus } from "@/atoms/server.atoms"
import { OfflineBanner } from "@/components/shared/offline-banner"
import { TV, TVButton, TVHeroCarousel, type TVHeroItem, TVPageSkeleton, TVPillButton, TVShelf, tvSize } from "@/components/tv"
import { trendingHeroItem } from "@/components/tv/tv-hero-items"
import { SCRIM_SCROLL_THRESHOLD, TVNavScrim, useScrolledPast } from "@/components/tv/tv-nav-scrim"
import { useIsServerConnected } from "@/lib/offline"
import { SEARCH_MEDIA_GENRES } from "@/lib/search/search-constants"
import Ionicons from "@expo/vector-icons/Ionicons"
import { router, useIsFocused } from "expo-router"
import * as React from "react"
import { FlatList, Platform, Pressable, ScrollView, Text, TVFocusGuideView, View } from "react-native"
import { useDiscoverPorts } from "../application/ports-context"
import type { DiscoverAnime } from "../domain/discover-anime.ts"
import { getCurrentSeasonLabel, getPreviousSeasonLabel } from "../domain/seasons.ts"

type Shelf = {
    key: string
    title: string
    media: DiscoverAnime[]
}

export function TVDiscoverScreen() {
    // Only the webOS nav scrim follows the scroll (it fades in with a CSS
    // transition once the hero scrolls away).
    const [scrolled, onScroll] = useScrolledPast(SCRIM_SCROLL_THRESHOLD)
    const isFocused = useIsFocused()
    const isConnected = useIsServerConnected()
    const serverStatus = useServerStatus()
    const [genre, setGenre] = React.useState<string | null>(null)
    const [searchButton, setSearchButton] = React.useState<React.ElementRef<typeof Pressable> | null>(null)
    const discover = useDiscoverPorts()
    const trending = discover.useTrendingAnime(genre ? [genre] : undefined)
    const current = discover.useCurrentSeasonAnime()
    const recent = discover.useRecentlyAired()
    const past = discover.usePastSeasonAnime()
    const upcoming = discover.useUpcomingAnime()
    const movies = discover.useTrendingMovies()
    const missed = discover.useMissedSequels()
    const hideScore = serverStatus?.settings?.anilist?.hideAudienceScore ?? false

    const trendingMedia = React.useMemo(() => trending.media ?? [], [trending.media])

    const heroItems = React.useMemo<TVHeroItem[]>(() => (
        trendingMedia
            .filter(media => !!media.bannerImage)
            .slice(0, 12)
            .map(media => trendingHeroItem(media, { hideScore }))
    ), [hideScore, trendingMedia])

    const shelves = React.useMemo<Shelf[]>(() => [
        {
            key: "trending",
            title: "Trending right now",
            media: trendingMedia,
        },
        {
            key: "recent",
            title: "Aired recently",
            media: recent.media ?? [],
        },
        {
            key: "season",
            title: `Top of ${getCurrentSeasonLabel()}`,
            media: current.media ?? [],
        },
        {
            key: "past-season",
            title: `Best of ${getPreviousSeasonLabel()}`,
            media: past.media ?? [],
        },
        {
            key: "upcoming",
            title: "Coming soon",
            media: upcoming.media ?? [],
        },
        {
            key: "movies",
            title: "Trending movies",
            media: movies.media ?? [],
        },
        {
            key: "missed",
            title: "You might have missed",
            media: missed.media ?? [],
        },
    ].filter(shelf => shelf.media.length > 0), [
        current.media,
        missed.media,
        movies.media,
        past.media,
        recent.media,
        trendingMedia,
        upcoming.media,
    ])

    const genreOptions = React.useMemo(() => [null, ...SEARCH_MEDIA_GENRES], [])

    if (!isConnected) {
        return (
            <View style={{ flex: 1, backgroundColor: "#0a0a0a" }}>
                <OfflineBanner />
                <View
                    style={{
                        flex: 1,
                        alignItems: "center",
                        justifyContent: "center",
                        gap: tvSize(10),
                        paddingHorizontal: TV.gutter,
                    }}
                >
                    <Ionicons name="cloud-offline-outline" size={tvSize(48)} color="rgba(255,255,255,0.2)" />
                    <Text className="font-semibold text-white/45" style={{ fontSize: tvSize(22) }}>
                        Connect to your server to discover content
                    </Text>
                </View>
            </View>
        )
    }

    if (trending.status.isLoading && heroItems.length === 0 && shelves.length === 0) {
        return <TVPageSkeleton hero />
    }

    return (
        <View className="flex-1 bg-background">
            <ScrollView
                style={{ flex: 1 }}
                fadingEdgeLength={{ start: TV.navInset + tvSize(18), end: 0 }}
                contentContainerStyle={{ paddingBottom: tvSize(80), gap: TV.sectionGap }}
                showsVerticalScrollIndicator={false}
                onScroll={Platform.OS === "web" ? onScroll : undefined}
                scrollEventThrottle={16}
            >
                <TVHeroCarousel
                    items={heroItems}
                    active={isFocused}
                    preferred
                    loading={trending.status.isLoading || trending.status.isFetching}
                />

                <View style={{ gap: tvSize(14) }}>
                    <TVFocusGuideView
                        autoFocus={isFocused}
                        destinations={searchButton ? [searchButton] : undefined}
                        style={{
                            paddingHorizontal: TV.gutter,
                            flexDirection: "row",
                            alignItems: "center",
                            justifyContent: "space-between",
                        }}
                    >
                        <View>
                            <Text className="font-bold text-white" style={{ marginTop: tvSize(3), fontSize: tvSize(28) }}>
                                Genre
                            </Text>
                        </View>
                        <TVButton
                            ref={setSearchButton}
                            label="Search anime"
                            variant="secondary"
                            size="compact"
                            icon={<Ionicons name="search" size={tvSize(20)} color="white" />}
                            onPress={() => router.push({
                                pathname: "/(app)/(tabs)/discover/search",
                                params: { type: "anime" },
                            })}
                        />
                    </TVFocusGuideView>
                    <TVFocusGuideView trapFocusLeft trapFocusRight>
                        <FlatList
                            horizontal
                            data={genreOptions}
                            keyExtractor={item => item ?? "all"}
                            showsHorizontalScrollIndicator={false}
                            contentContainerStyle={{
                                paddingHorizontal: TV.gutter,
                                paddingTop: tvSize(8),
                                paddingBottom: tvSize(10),
                                gap: tvSize(10),
                            }}
                            renderItem={({ item, index }) => (
                                <TVPillButton
                                    label={item ?? "All"}
                                    active={genre === item}
                                    preferred={heroItems.length === 0 && index === 0}
                                    onPress={() => setGenre(item)}
                                />
                            )}
                        />
                    </TVFocusGuideView>
                </View>

                {shelves.map((shelf, index) => (
                    <TVShelf
                        key={shelf.key}
                        title={shelf.title}
                        media={shelf.media}
                        showAudienceScore
                        first={heroItems.length === 0 && index === 0}
                    />
                ))}
            </ScrollView>
            <TVNavScrim shown={scrolled} />
        </View>
    )
}
