import { TVEpisodeCard, type TVEpisodeCardProps } from "@/components/tv/tv-episode-card"
import { saveEpisodeProgress } from "@/components/tv/tv-episode-actions"
import { useTVFocus, TVFocusScaleView } from "@/components/tv/tv-focus"
import { requestTVFocus } from "@/components/tv/tv-native"
import { tvSize } from "@/components/tv/tv-scale"
import { EPISODE_CARD_WIDTH, WATCHED_EYE, WATCHED_EYE_BUTTON_WIDTH } from "@/components/tv/tv-watched-eye-layout"
import { Ionicons } from "@/lib/icons/Ionicons"
import { watchedEyeLook, watchedEyeToggle } from "@/lib/player/mark-watched"
import { registerFocusSatellite } from "@/lib/webos/spatial-navigation"
import * as React from "react"
import { BackHandler, Platform, Pressable, View } from "react-native"

export type WatchedEye = {
    mediaId: number
    /** The episode's number in the list progress (progressNumber). */
    episodeNumber: number
    /** The profile's list progress for the anime. */
    progress: number
    totalEpisodes?: number | null
}

type Props = TVEpisodeCardProps & {
    /** Main episodes of an anime with an AniList id get the eye; others are a plain card. */
    eye?: WatchedEye
}

/**
 * Garceslab Anime: an episode card of the anime page with its watched "eye"
 * at the right end of the title line (docs/features/episode-progress.md). The eye
 * always shows the state (open = watched, slashed = not watched). On webOS,
 * Down from the episode moves to it (it sits under the art), Up or Back
 * returns to the episode, Down goes on to what is below, Left / Right move
 * between the eyes of a row; Left / Right on the episodes never stop on it.
 * OK on the eye toggles it; OK on the episode itself plays it, as before.
 */
export const TVEpisodeCardWithEye = React.memo(
    React.forwardRef<React.ElementRef<typeof Pressable>, Props>(
        function TVEpisodeCardWithEye({ eye, ...cardProps }, forwardedRef) {
            const cardRef = React.useRef<React.ElementRef<typeof Pressable> | null>(null)
            const setCardRef = React.useCallback((node: React.ElementRef<typeof Pressable> | null) => {
                cardRef.current = node
                if (typeof forwardedRef === "function") forwardedRef(node)
                else if (forwardedRef) forwardedRef.current = node
            }, [forwardedRef])

            if (!eye || eye.mediaId <= 0 || eye.episodeNumber <= 0) {
                return <TVEpisodeCard ref={setCardRef} {...cardProps} />
            }

            return (
                <View style={{ width: tvSize(EPISODE_CARD_WIDTH) }}>
                    <TVEpisodeCard ref={setCardRef} {...cardProps} trailingInset={tvSize(WATCHED_EYE.textInset)} />
                    <WatchedEyeButton eye={eye} cardRef={cardRef} />
                </View>
            )
        },
    ),
)

function WatchedEyeButton({ eye, cardRef }: { eye: WatchedEye; cardRef: React.RefObject<React.ElementRef<typeof Pressable> | null> }) {
    const toggle = watchedEyeToggle(eye.episodeNumber, eye.progress)
    const look = watchedEyeLook(toggle.watched)
    const focus = useTVFocus(1.12, toggle.label)
    const eyeRef = React.useRef<React.ElementRef<typeof Pressable> | null>(null)
    // webOS focus engine: the eye is its card's satellite (Down from the card, Up back).
    React.useEffect(() => {
        if (Platform.OS !== "web") return
        const eyeNode = eyeRef.current as unknown as HTMLElement | null
        const cardNode = cardRef.current as unknown as HTMLElement | null
        if (!eyeNode || !cardNode) return
        return registerFocusSatellite(eyeNode, cardNode)
    })
    const backSubscription = React.useRef<{ remove: () => void } | null>(null)

    const dropBack = React.useCallback(() => {
        backSubscription.current?.remove()
        backSubscription.current = null
    }, [])
    React.useEffect(() => dropBack, [dropBack])

    const size = tvSize(WATCHED_EYE.size)
    return (
        <Pressable
            ref={eyeRef}
            onPress={() => {
                void saveEpisodeProgress(eye.mediaId, eye.totalEpisodes, toggle.nextProgress, toggle.toast)
            }}
            onFocus={() => {
                focus.focus()
                // Back on the eye returns to its episode instead of leaving the page.
                dropBack()
                backSubscription.current = BackHandler.addEventListener("hardwareBackPress", () => {
                    requestTVFocus(cardRef.current)
                    return true
                })
            }}
            onBlur={() => {
                focus.blur()
                dropBack()
            }}
            accessibilityRole="button"
            accessibilityLabel={toggle.label}
            accessibilityState={{ checked: toggle.watched }}
            // The button reaches past the card's edge (for the focus engine, see
            // tv-watched-eye-layout.ts); the eye itself is drawn inside the card.
            style={{
                position: "absolute",
                top: tvSize(WATCHED_EYE.top),
                right: -tvSize(WATCHED_EYE.overhang),
                width: tvSize(WATCHED_EYE_BUTTON_WIDTH),
                height: size,
                zIndex: 2,
            }}
        >
            <TVFocusScaleView
                style={[
                    focus.style,
                    {
                        width: size,
                        height: size,
                        borderRadius: size / 2,
                        alignItems: "center",
                        justifyContent: "center",
                        borderWidth: tvSize(2),
                        borderColor: focus.focused ? "#ffffff" : "transparent",
                        backgroundColor: focus.focused
                            ? "rgba(255,255,255,0.18)"
                            : toggle.watched ? "rgba(164,67,207,0.32)" : "rgba(255,255,255,0.06)",
                    },
                ]}
            >
                <Ionicons
                    name={look.icon}
                    size={tvSize(22)}
                    color={look.dimmed ? "rgba(255,255,255,0.45)" : "#ffffff"}
                />
            </TVFocusScaleView>
        </Pressable>
    )
}
