import { requestTVFocus } from "@/components/tv/tv-native"
import { TVFocusScaleView, useTVFocus } from "@/components/tv/tv-focus"
import { tvSize } from "@/components/tv/tv-scale"
import type { SkipSegmentKind } from "../domain/skip-button"
import SkipForward from "lucide-react-native/icons/skip-forward"
import * as React from "react"
import { Platform, Pressable, Text } from "react-native"

const FADE_MS = 200
/** How many frames it asks for the focus, while the focus tree settles (as the controls do). */
const FOCUS_TRIES = 5

const LABEL: Record<SkipSegmentKind, string> = { op: "Skip intro", ed: "Skip outro" }

/**
 * Garceslab Anime (#81): the floating "Skip intro" / "Skip outro" button,
 * Netflix-style: one button over the video in the bottom-right corner, with
 * no card and no controls bar, and with the focus, so one OK press skips.
 * When it goes away it fades out (a CSS transition on webOS, run by the
 * compositor) and can't be focused or pressed meanwhile; the controls'
 * hidden target then takes the focus back. When it shows is decided by
 * src/features/player/domain/skip-button.ts; `bottom` keeps it above the
 * subtitles.
 */
export function TVSkipButton({
    segment,
    bottom,
    onSkip,
}: {
    segment: SkipSegmentKind | null
    bottom: number
    onSkip: () => void
}) {
    const ref = React.useRef<React.ElementRef<typeof Pressable>>(null)
    const focus = useTVFocus(1.06)
    const fades = Platform.OS === "web"
    // The label it fades out with, and whether it is still on screen.
    const [last, setLast] = React.useState<SkipSegmentKind | null>(segment)
    const [entered, setEntered] = React.useState(false)
    if (segment && segment !== last) setLast(segment)

    React.useEffect(() => {
        if (segment) {
            // One frame at opacity 0 first, so the fade in runs.
            const frame = requestAnimationFrame(() => setEntered(true))
            return () => cancelAnimationFrame(frame)
        }
        setEntered(false)
        const timer = setTimeout(() => setLast(null), fades ? FADE_MS + 50 : 0)
        return () => clearTimeout(timer)
    }, [fades, segment])

    // Takes the focus as it shows, retrying while the controls' hidden
    // target (removed while the button shows) lets go of it.
    React.useEffect(() => {
        if (!segment) return
        let frame = 0
        let tries = 0
        const run = () => {
            requestTVFocus(ref.current)
            tries++
            if (tries < FOCUS_TRIES) frame = requestAnimationFrame(run)
        }
        const timer = setTimeout(run, 50)
        return () => {
            clearTimeout(timer)
            if (frame) cancelAnimationFrame(frame)
        }
    }, [segment])

    const label = segment ?? last
    if (!label || (!segment && !fades)) return null

    const active = segment !== null
    const color = focus.focused ? "#111111" : "#ffffff"
    return (
        <Pressable
            ref={ref}
            onPress={active ? onSkip : undefined}
            disabled={!active}
            focusable={active}
            hasTVPreferredFocus={active}
            onFocus={focus.focus}
            onBlur={focus.blur}
            accessibilityRole="button"
            accessibilityLabel={LABEL[label]}
            pointerEvents={active ? "auto" : "none"}
            style={[
                {
                    position: "absolute",
                    right: tvSize(64),
                    bottom,
                    zIndex: 150,
                    opacity: active && (entered || !fades) ? 1 : 0,
                },
                fades ? FADE : null,
            ]}
        >
            <TVFocusScaleView
                style={[
                    focus.style,
                    {
                        height: tvSize(64),
                        paddingHorizontal: tvSize(28),
                        borderRadius: tvSize(32),
                        borderWidth: tvSize(2),
                        borderColor: focus.focused ? "#ffffff" : "rgba(255,255,255,0.7)",
                        backgroundColor: focus.focused ? "#ffffff" : "rgba(0,0,0,0.55)",
                        flexDirection: "row",
                        alignItems: "center",
                    },
                ]}
            >
                <SkipForward size={tvSize(24)} color={color} />
                <Text className="font-bold" style={{ color, fontSize: tvSize(22), marginLeft: tvSize(10) }}>{LABEL[label]}</Text>
            </TVFocusScaleView>
        </Pressable>
    )
}

const FADE = {
    transitionProperty: "opacity",
    transitionDuration: `${FADE_MS}ms`,
    transitionTimingFunction: "ease-out",
} as object
