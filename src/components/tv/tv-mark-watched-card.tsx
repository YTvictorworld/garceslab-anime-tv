import { TVEpisodeTagPill } from "@/components/tv/tv-episode-tag-pill"
import { TVButton } from "@/components/tv/tv-focus"
import { requestTVFocus } from "@/components/tv/tv-native"
import { tvSize } from "@/components/tv/tv-scale"
import { EPISODE_TAG_SPOKEN, type EpisodeTagKind } from "@/lib/episode-tags/episode-tags"
import { MARK_PROMPT_DEFAULT_FOCUS } from "@/lib/player/mark-watched"
import { Image } from "expo-image"
import * as React from "react"
import { Pressable, Text, TVFocusGuideView, View } from "react-native"

type Props = {
    kicker: string
    title: string
    tag?: EpisodeTagKind
    note?: string
    image?: string
    confirmLabel: string
    secondaryLabel: string
    cancelLabel: string
    onConfirm: () => void
    onSecondary: () => void
    onCancel: () => void
}

const CARD_WIDTH = 580
const THUMB_WIDTH = 176

/**
 * Garceslab Anime: the player's "Mark as watched and continue" question before
 * the credits and 85 % (docs/features/episode-progress.md), in the same bottom-right corner as
 * the Up next card, with the video still visible. Three full-width buttons
 * stacked, so long labels fit and Up / Down move between them; Back is the
 * last one (stay). It opens on "Continue without marking": a quick OK (even
 * the end of the press that opened it) never marks the episode by accident.
 */
export function TVMarkWatchedCard({
    kicker,
    title,
    tag,
    note,
    image,
    confirmLabel,
    secondaryLabel,
    cancelLabel,
    onConfirm,
    onSecondary,
    onCancel,
}: Props) {
    const confirmRef = React.useRef<React.ElementRef<typeof Pressable>>(null)
    const secondaryRef = React.useRef<React.ElementRef<typeof Pressable>>(null)
    const cancelRef = React.useRef<React.ElementRef<typeof Pressable>>(null)

    React.useEffect(() => {
        let innerFrame = 0
        const outerFrame = requestAnimationFrame(() => {
            innerFrame = requestAnimationFrame(() => {
                const target = MARK_PROMPT_DEFAULT_FOCUS === "confirm" ? confirmRef : MARK_PROMPT_DEFAULT_FOCUS === "cancel" ? cancelRef : secondaryRef
                requestTVFocus(target.current)
            })
        })
        return () => {
            cancelAnimationFrame(outerFrame)
            if (innerFrame) cancelAnimationFrame(innerFrame)
        }
    }, [])

    return (
        <View
            pointerEvents="box-none"
            style={{
                position: "absolute",
                right: tvSize(64),
                bottom: tvSize(64),
                zIndex: 200,
                width: tvSize(CARD_WIDTH),
                borderRadius: tvSize(20),
                borderWidth: tvSize(2),
                borderColor: "rgba(255,255,255,0.12)",
                backgroundColor: "rgba(14,14,16,0.92)",
                padding: tvSize(20),
            }}
        >
            <View style={{ flexDirection: "row", alignItems: "flex-start" }}>
                {image ? (
                    <View
                        style={{
                            width: tvSize(THUMB_WIDTH),
                            height: tvSize(THUMB_WIDTH * 9 / 16),
                            borderRadius: tvSize(10),
                            overflow: "hidden",
                            backgroundColor: "rgba(255,255,255,0.08)",
                            marginRight: tvSize(18),
                            flexShrink: 0,
                        }}
                    >
                        <Image source={{ uri: image }} style={{ width: "100%", height: "100%" }} contentFit="cover" transition={150} />
                    </View>
                ) : null}
                <View style={{ flex: 1, minWidth: 0 }}>
                    <Text className="font-bold text-white/55" style={{ fontSize: tvSize(16), letterSpacing: tvSize(0.6) }} numberOfLines={1}>
                        {kicker}
                    </Text>
                    <Text
                        className="font-bold text-white"
                        style={{ fontSize: tvSize(23), lineHeight: tvSize(30), marginTop: tvSize(4) }}
                        numberOfLines={2}
                        accessibilityLabel={tag ? `${title}, ${EPISODE_TAG_SPOKEN[tag]}` : undefined}
                    >
                        {title}
                    </Text>
                    {tag ? <TVEpisodeTagPill kind={tag} size={15} style={{ marginTop: tvSize(8) }} /> : null}
                </View>
            </View>
            {note ? (
                <Text className="text-white/65" style={{ fontSize: tvSize(18), lineHeight: tvSize(25), marginTop: tvSize(14) }} numberOfLines={3}>
                    {note}
                </Text>
            ) : null}

            {/* Margins, not gap: webOS 6 (Chromium 79) has no flexbox gap. */}
            <TVFocusGuideView trapFocusLeft trapFocusRight trapFocusUp trapFocusDown style={{ marginTop: tvSize(18) }}>
                <TVButton ref={confirmRef} label={confirmLabel} variant="primary" onPress={onConfirm} />
                <View style={{ marginTop: tvSize(10) }}>
                    <TVButton ref={secondaryRef} label={secondaryLabel} variant="secondary" onPress={onSecondary} />
                </View>
                <View style={{ marginTop: tvSize(10) }}>
                    <TVButton ref={cancelRef} label={cancelLabel} variant="secondary" size="compact" onPress={onCancel} />
                </View>
            </TVFocusGuideView>
        </View>
    )
}
