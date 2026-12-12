import {
    TVButton,
    TVInput,
    TVMediaGrid,
    TVSearchFilterDrawer,
    TVToolbar,
    TV,
    tvSize,
    useTVFocus,
} from "@/components/tv"
import { TVOnScreenKeyboard } from "@/components/tv/tv-on-screen-keyboard"
import { listStatusLabel, useListStatusById } from "@/features/my-lists"
import {
    getActiveFiltersCount,
    isSearchActive,
    searchParamsAtom,
    type SearchParams,
} from "@/lib/search/search.atoms"
import { SEARCH_DEBOUNCE_MS, searchQueryFor } from "@/lib/tv-keyboard"
import Ionicons from "@expo/vector-icons/Ionicons"
import { router } from "expo-router"
import { useAtom } from "jotai"
import * as React from "react"
import {
    ActivityIndicator,
    Animated,
    Pressable,
    Text,
    TVFocusGuideView,
    View,
} from "react-native"
import { useSearchPorts } from "../application/ports-context"
import { useInfiniteAnimeSearch } from "../application/use-anime-search"
import { useSearchSuggestions } from "../application/use-search-suggestions"
import { resultLabels } from "../domain/result-labels"
import { completedSearchTitle, type SearchSuggestion, suggestionDetail } from "../domain/search-suggestions"

/**
 * Search as you type: the on-screen keyboard changes the text with every
 * key, and the search runs 250 ms after the last one (from two letters on;
 * a newer query cancels the one still running). The TV's own keyboard only
 * hands its text over when it closes, so it stays as a fallback in the bar.
 *
 * Garceslab Anime: the TV's one search screen, opened from Discover and from
 * the Anime tab's search button. It searches the whole AniList catalogue, and
 * results in the profile's lists carry their status ("Watching · Ep 53").
 */
export function TVSearchScreen() {
    const [params, setParams] = useAtom(searchParamsAtom)
    const [input, setInput] = React.useState(params.title ?? "")
    const [filterOpen, setFilterOpen] = React.useState(false)

    React.useEffect(() => {
        const title = searchQueryFor(input)
        const timer = setTimeout(() => {
            setParams(current => current.title === title && current.type === "anime"
                ? current
                : { ...current, type: "anime", title })
        }, SEARCH_DEBOUNCE_MS)
        return () => clearTimeout(timer)
    }, [input, setParams])

    const shouldQuery = isSearchActive(params)
    const primary = useInfiniteAnimeSearch(params, shouldQuery, { keepPrevious: true })
    const primaryMedia = React.useMemo(() => (
        shouldQuery
            ? primary.data?.pages
                .flatMap(page => page?.Page?.media ?? [])
                .filter(Boolean) ?? []
            : []
    ), [primary.data?.pages, shouldQuery])
    const activeFilters = getActiveFiltersCount(params)
    const typed = input.trim()
    const waitingForLetters = typed.length > 0 && !searchQueryFor(input)
    // Suggestions come from one hook: the server's title index (prefix matches), else AniList.
    const { suggestions, isFetching: searching, fromIndex } = useSearchSuggestions(params.title, params)

    // AniList matches whole words only, so "blea" finds nothing there while the index
    // already suggests Bleach. Then the results show the AniList search for the first
    // suggestion's full title instead of an empty page.
    const completion = completedSearchTitle({
        title: params.title,
        primaryDone: shouldQuery && !primary.isFetching,
        primaryCount: primaryMedia.length,
        fromIndex,
        firstSuggestion: suggestions[0]?.title,
    })
    const completedParams = React.useMemo(() => ({ ...params, title: completion }), [params, completion])
    const completed = useInfiniteAnimeSearch(completedParams, !!completion, { keepPrevious: false })
    const search = completion ? completed : primary
    const media = React.useMemo(() => (
        completion
            ? completed.data?.pages.flatMap(page => page?.Page?.media ?? []).filter(Boolean) ?? []
            : primaryMedia
    ), [completion, completed.data?.pages, primaryMedia])

    const listStatus = useListStatusById()
    const labels = React.useMemo(() => resultLabels(media, id => {
        const entry = listStatus.get(id)
        return entry ? listStatusLabel(entry) : undefined
    }), [media, listStatus])

    const loadMore = React.useCallback(() => {
        if (search.hasNextPage && !search.isFetchingNextPage) {
            void search.fetchNextPage()
        }
    }, [search])

    const applyFilters = React.useCallback((next: SearchParams) => {
        setParams({ ...next, type: "anime", title: searchQueryFor(input) })
    }, [input, setParams])

    const { openAnime } = useSearchPorts()
    const openMedia = React.useCallback((item: { id: number }) => {
        openAnime(item.id)
    }, [openAnime])

    return (
        <View className="flex-1 bg-background">
            <TVMediaGrid
                media={search.isLoading ? [] : media}
                query={params.title ?? undefined}
                showAudienceScore
                loadingMore={search.isFetchingNextPage}
                onEndReached={loadMore}
                onMediaPress={openMedia}
                captionById={labels}
                header={(
                    <View>
                        <TVToolbar>
                            <TVButton
                                label="Back"
                                variant="ghost"
                                size="compact"
                                icon={<Ionicons name="arrow-back" size={tvSize(20)} color="white" />}
                                onPress={() => router.back()}
                            />
                            <View style={{ flex: 1, maxWidth: tvSize(760) }}>
                                {/* Shows what is typed; OK on it opens the TV's own keyboard (fallback). */}
                                <TVInput
                                    value={input}
                                    onChangeText={setInput}
                                    placeholder="Search anime"
                                    accessibilityLabel="Search text. Press OK to type with the TV keyboard"
                                    placeholderTextColor="rgba(255,255,255,0.35)"
                                    autoCorrect={false}
                                    autoCapitalize="none"
                                    returnKeyType="search"
                                    icon={(
                                        <Ionicons
                                            name="search"
                                            size={tvSize(22)}
                                            color="rgba(255,255,255,0.58)"
                                        />
                                    )}
                                />
                            </View>
                            <TVButton
                                label={activeFilters ? `Filters (${activeFilters})` : "Filters"}
                                variant="secondary"
                                size="compact"
                                icon={<Ionicons name="options-outline" size={tvSize(20)} color="white" />}
                                onPress={() => setFilterOpen(true)}
                            />
                        </TVToolbar>

                        <View
                            style={{
                                flexDirection: "row",
                                gap: tvSize(56),
                                paddingHorizontal: TV.gutter,
                                paddingTop: tvSize(26),
                                paddingBottom: tvSize(10),
                                maxWidth: tvSize(1320) + TV.gutter * 2,
                                width: "100%",
                                alignSelf: "center",
                            }}
                        >
                            <TVFocusGuideView autoFocus trapFocusLeft>
                                <TVOnScreenKeyboard value={input} onChange={setInput} maxLength={60} preferred />
                            </TVFocusGuideView>

                            <TVFocusGuideView autoFocus trapFocusRight style={{ flex: 1, gap: tvSize(8) }}>
                                <View style={{ flexDirection: "row", alignItems: "center", gap: tvSize(12), marginBottom: tvSize(6) }}>
                                    <Text className="font-semibold text-white/60" style={{ fontSize: tvSize(18), letterSpacing: tvSize(1), textTransform: "uppercase" }}>
                                        Suggestions
                                    </Text>
                                    {searching ? <ActivityIndicator size="small" color="#a89fff" /> : null}
                                </View>
                                {suggestions.length > 0 ? suggestions.map(item => (
                                    <TVSuggestion key={item.id} suggestion={item} query={typed} onPress={openMedia} />
                                )) : (
                                    <Text className="text-white/40" style={{ fontSize: tvSize(20) }}>
                                        {waitingForLetters
                                            ? "Keep typing: suggestions start at 2 letters."
                                            : shouldQuery && !searching
                                                // Without the server's title index, AniList matches whole words only (a lone "blea" finds nothing).
                                                ? (params.title ? `No results for “${params.title}” yet. Keep typing the whole word.` : "No titles match these filters")
                                                : !typed ? "Type with the keyboard: results appear as you go." : ""}
                                    </Text>
                                )}
                            </TVFocusGuideView>
                        </View>
                    </View>
                )}
                emptyComponent={search.isLoading ? (
                    <View
                        style={{
                            minHeight: tvSize(200),
                            alignItems: "center",
                            justifyContent: "center",
                        }}
                    >
                        <ActivityIndicator size="large" color="#e6b0fd" />
                    </View>
                ) : undefined}
                emptyTitle={shouldQuery
                    ? (params.title ? `No results for “${completion ?? params.title}”` : "No titles match these filters")
                    : "Search the AniList catalog"}
                emptyText={shouldQuery
                    ? "Try another title or change the filters."
                    : "Use the keyboard or the filters above."}
            />

            <TVSearchFilterDrawer
                open={filterOpen}
                onOpenChange={setFilterOpen}
                params={params}
                onApply={applyFilters}
            />
        </View>
    )
}

const TVSuggestion = React.memo(function TVSuggestion({ suggestion, query, onPress }: { suggestion: SearchSuggestion; query: string; onPress: (suggestion: SearchSuggestion) => void }) {
    const focusState = useTVFocus(1.02, `suggestion-${suggestion.id}`)
    const title = suggestion.title
    const detail = suggestionDetail(suggestion)
    const color = focusState.focused ? "#000000" : "#ffffff"
    return (
        <Pressable
            onPress={() => onPress(suggestion)}
            onFocus={focusState.focus}
            onBlur={focusState.blur}
            accessibilityRole="button"
            accessibilityLabel={detail ? `${title}, ${detail}` : title}
        >
            <Animated.View
                style={[
                    focusState.style,
                    {
                        flexDirection: "row",
                        alignItems: "center",
                        gap: tvSize(14),
                        minHeight: tvSize(56),
                        paddingHorizontal: tvSize(18),
                        borderRadius: tvSize(12),
                        borderWidth: tvSize(2),
                        backgroundColor: focusState.focused ? "#ffffff" : "rgba(255,255,255,0.04)",
                        borderColor: focusState.focused ? "#ffffff" : "transparent",
                    },
                ]}
            >
                <Ionicons name="search" size={tvSize(18)} color={focusState.focused ? "#000000" : "rgba(255,255,255,0.45)"} />
                <Text numberOfLines={1} style={{ flex: 1, color, fontSize: tvSize(21) }}>
                    <HighlightedTitle title={title} query={query} focused={focusState.focused} />
                </Text>
                {detail ? (
                    // The matched synonym can be long: it may take up to 45 % of the row, on one line.
                    <Text numberOfLines={1} style={{ maxWidth: "45%", color: focusState.focused ? "rgba(0,0,0,0.6)" : "rgba(255,255,255,0.4)", fontSize: tvSize(16) }}>{detail}</Text>
                ) : null}
            </Animated.View>
        </Pressable>
    )
})

/** The typed letters in bold where the title contains them. */
function HighlightedTitle({ title, query, focused }: { title: string; query: string; focused: boolean }) {
    const index = query ? title.toLowerCase().indexOf(query.toLowerCase()) : -1
    if (index < 0) return <>{title}</>
    return (
        <>
            {title.slice(0, index)}
            <Text style={{ fontWeight: "700", color: focused ? "#000000" : "#c9c3ff" }}>{title.slice(index, index + query.length)}</Text>
            {title.slice(index + query.length)}
        </>
    )
}
