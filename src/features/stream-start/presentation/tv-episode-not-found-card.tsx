import { TVButton } from "@/components/tv/tv-focus"
import { tvSize } from "@/components/tv/tv-scale"
import { focusElement, focusInitial } from "@/lib/webos/spatial-navigation"
import Ionicons from "@expo/vector-icons/Ionicons"
import * as React from "react"
import { Modal, Platform, Text, TVFocusGuideView, View } from "react-native"
import { EPISODE_NOT_FOUND_TEXT, episodeNotFoundCard } from "../domain/episode-not-found.ts"

/**
 * Garceslab Anime: the card shown when the episode has no release (episode-not-found.ts), mounted
 * once in the app layout (TV). Centred over the screen, in the drawers' colours; OK (focused) and
 * Back close it and give the focus back to where it was, "Try again" runs the same start again.
 */
export function TVEpisodeNotFoundCard() {
    const state = React.useSyncExternalStore(episodeNotFoundCard.subscribe, episodeNotFoundCard.state, episodeNotFoundCard.state)

    // Where the focus goes back when the card closes: what had it when the card opened.
    const previousFocus = React.useRef<HTMLElement | null>(null)
    React.useEffect(() => {
        if (Platform.OS !== "web") return
        if (state.open) {
            const active = document.activeElement
            previousFocus.current = active instanceof HTMLElement && active !== document.body ? active : null
            return
        }
        const previous = previousFocus.current
        previousFocus.current = null
        if (state.id === 0) return
        requestAnimationFrame(() => {
            if (previous?.isConnected && focusElement(previous, { reveal: false })) return
            focusInitial()
        })
    }, [state.id, state.open])

    if (!state.open) return null

    return (
        <Modal visible transparent animationType="none" onRequestClose={episodeNotFoundCard.close}>
            <View
                style={{
                    position: "absolute",
                    inset: 0,
                    backgroundColor: "rgba(0,0,0,0.65)",
                    alignItems: "center",
                    justifyContent: "center",
                    zIndex: 9999,
                }}
            >
                <TVFocusGuideView
                    trapFocusLeft
                    trapFocusRight
                    trapFocusUp
                    trapFocusDown
                    style={{
                        width: tvSize(640),
                        backgroundColor: "#0d0b0f",
                        borderWidth: tvSize(2),
                        borderColor: "rgba(255,255,255,0.08)",
                        borderRadius: tvSize(24),
                        paddingHorizontal: tvSize(40),
                        paddingVertical: tvSize(40),
                        alignItems: "center",
                        gap: tvSize(20),
                    }}
                >
                    <Ionicons name="sad-outline" size={tvSize(72)} color="rgba(255,255,255,0.75)" accessibilityLabel="Sad face" />
                    <Text
                        className="text-white font-black text-center"
                        style={{ fontSize: tvSize(26), lineHeight: tvSize(34) }}
                        accessibilityRole="header"
                    >
                        {EPISODE_NOT_FOUND_TEXT.title}
                    </Text>
                    <Text className="text-white/60 text-center" style={{ fontSize: tvSize(20), lineHeight: tvSize(28) }}>
                        {EPISODE_NOT_FOUND_TEXT.body}
                    </Text>
                    <View style={{ flexDirection: "row", gap: tvSize(12), marginTop: tvSize(8) }}>
                        <TVButton
                            label="OK"
                            variant="primary"
                            hasTVPreferredFocus
                            accessibilityLabel="OK, close"
                            onPress={episodeNotFoundCard.close}
                        />
                        {episodeNotFoundCard.canRetry() ? (
                            <TVButton
                                label="Try again"
                                variant="secondary"
                                accessibilityLabel="Try again"
                                onPress={episodeNotFoundCard.tryAgain}
                            />
                        ) : null}
                    </View>
                </TVFocusGuideView>
            </View>
        </Modal>
    )
}
