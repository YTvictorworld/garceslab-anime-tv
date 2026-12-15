import { useMediaEntryListDataValue } from "@/atoms/anilist-collection.atoms"
import { TVFocusScaleView, useTVFocus } from "@/components/tv/tv-focus"
import { TVLazyImage } from "@/components/tv/tv-lazy-image"
import { rowItemLayout, TV, tvSize } from "@/components/tv/tv-scale"
import { FRANCHISE_GROUP_LABELS, type FranchiseEntry, franchiseProgressLabel } from "@/lib/anime-seasons/franchise"
import RadioTower from "lucide-react-native/icons/radio-tower"
import * as React from "react"
import { FlatList, Pressable, Text, TVFocusGuideView, View } from "react-native"

const CARD_WIDTH = tvSize(320)
const CARD_HEIGHT = tvSize(104)
const COVER_WIDTH = tvSize(68)
const GROUP_LABEL_HEIGHT = tvSize(30)
const SEASONS_ROW_LAYOUT = rowItemLayout(CARD_WIDTH)
const LILAC = "#e6b0fd"

type TVSeasonsRowProps = {
    entries: FranchiseEntry[]
    /** Focus the open entry when the row mounts (the page was opened from this row). */
    focusCurrent: boolean
    onSelect: (entry: FranchiseEntry) => void
}

/**
 * Garceslab Anime: the franchise's seasons, movies and OVAs on the anime
 * page, one row of small cards with each group's name above its first card.
 * The open entry is highlighted; Left/Right move along the row, Down goes on
 * to the tabs and the episodes.
 */
export const TVSeasonsRow = React.memo(function TVSeasonsRow({ entries, focusCurrent, onSelect }: TVSeasonsRowProps) {
    const currentIndex = entries.findIndex(entry => entry.current)

    const renderItem = React.useCallback(({ item }: { item: FranchiseEntry }) => (
        <TVSeasonCard
            entry={item}
            preferred={focusCurrent && item.current}
            onSelect={onSelect}
        />
    ), [focusCurrent, onSelect])

    if (entries.length === 0) return null

    return (
        <View accessibilityLabel="Seasons" style={{ marginTop: tvSize(14) }}>
            <TVFocusGuideView trapFocusLeft trapFocusRight>
                <FlatList
                    horizontal
                    data={entries}
                    renderItem={renderItem}
                    keyExtractor={item => String(item.media.id)}
                    getItemLayout={SEASONS_ROW_LAYOUT}
                    // The open entry is on screen even far into a long franchise.
                    initialScrollIndex={currentIndex > 3 ? currentIndex - 1 : undefined}
                    style={{ flexGrow: 0 }}
                    contentContainerStyle={{
                        paddingHorizontal: TV.gutter,
                        paddingTop: tvSize(4),
                        paddingBottom: tvSize(10),
                        gap: TV.cardGap,
                    }}
                    showsHorizontalScrollIndicator={false}
                    removeClippedSubviews={false}
                    initialNumToRender={8}
                    maxToRenderPerBatch={6}
                    windowSize={5}
                />
            </TVFocusGuideView>
        </View>
    )
})

type TVSeasonCardProps = {
    entry: FranchiseEntry
    preferred: boolean
    onSelect: (entry: FranchiseEntry) => void
}

const TVSeasonCard = React.memo(function TVSeasonCard({ entry, preferred, onSelect }: TVSeasonCardProps) {
    const focus = useTVFocus(1.05)
    const listData = useMediaEntryListDataValue("anime", entry.media.id)
    const { media } = entry
    const title = media.title?.userPreferred ?? media.title?.english ?? media.title?.romaji ?? "Untitled"
    const progress = franchiseProgressLabel(listData, media.episodes)
    const releasing = media.status === "RELEASING"
    const notYet = media.status === "NOT_YET_RELEASED"
    const heading = [entry.label, entry.year].filter(Boolean).join(" · ")
    const cover = media.coverImage?.medium ?? media.coverImage?.large
    const status = [entry.current ? "Now viewing" : null, releasing ? "Releasing" : notYet ? "Not yet released" : null, progress]
        .filter(Boolean).join(", ")

    return (
        <View style={{ width: CARD_WIDTH }}>
            <View style={{ height: GROUP_LABEL_HEIGHT, justifyContent: "flex-end", paddingBottom: tvSize(6) }}>
                {entry.groupStart ? (
                    <Text
                        className="font-bold uppercase text-white/50"
                        style={{ fontSize: tvSize(15), letterSpacing: tvSize(1.2) }}
                        numberOfLines={1}
                    >
                        {FRANCHISE_GROUP_LABELS[entry.group]}
                    </Text>
                ) : null}
            </View>
            <Pressable
                onPress={() => onSelect(entry)}
                onFocus={focus.focus}
                onBlur={focus.blur}
                hasTVPreferredFocus={preferred}
                accessibilityRole="button"
                accessibilityLabel={`${heading}: ${title}${status ? `, ${status}` : ""}`}
            >
                <TVFocusScaleView
                    style={[
                        focus.style,
                        {
                            height: CARD_HEIGHT,
                            flexDirection: "row",
                            overflow: "hidden",
                            borderRadius: tvSize(14),
                            borderWidth: tvSize(3),
                            borderColor: focus.focused ? "#ffffff" : entry.current ? LILAC : "transparent",
                            backgroundColor: entry.current ? "rgba(164,67,207,0.28)" : "rgba(255,255,255,0.07)",
                        },
                    ]}
                >
                    <View style={{ width: COVER_WIDTH, backgroundColor: "#181818" }}>
                        {cover ? (
                            <TVLazyImage
                                source={{ uri: cover }}
                                style={{ width: "100%", height: "100%" }}
                                contentFit="cover"
                                cachePolicy="memory-disk"
                                recyclingKey={`season-${media.id}`}
                                accessibilityIgnoresInvertColors
                            />
                        ) : null}
                    </View>
                    <View style={{ flex: 1, paddingHorizontal: tvSize(14), justifyContent: "center", gap: tvSize(3) }}>
                        <View style={{ flexDirection: "row", alignItems: "center", gap: tvSize(6) }}>
                            {releasing || notYet ? (
                                <RadioTower
                                    size={tvSize(17)}
                                    color={releasing ? LILAC : "rgba(255,255,255,0.6)"}
                                    strokeWidth={2.4}
                                />
                            ) : null}
                            <Text
                                className="font-bold"
                                style={{ fontSize: tvSize(18), color: entry.current ? LILAC : "#ffffff" }}
                                numberOfLines={1}
                            >
                                {heading}
                            </Text>
                        </View>
                        <Text className="font-medium text-white/80" style={{ fontSize: tvSize(16) }} numberOfLines={1}>
                            {title}
                        </Text>
                        {progress || releasing || notYet ? (
                            <Text
                                className="font-semibold"
                                style={{
                                    fontSize: tvSize(15),
                                    color: listData?.status === "COMPLETED" ? "#86efac" : "rgba(255,255,255,0.6)",
                                }}
                                numberOfLines={1}
                            >
                                {progress ?? (releasing ? "Releasing" : "Not yet released")}
                            </Text>
                        ) : null}
                    </View>
                </TVFocusScaleView>
            </Pressable>
        </View>
    )
})
