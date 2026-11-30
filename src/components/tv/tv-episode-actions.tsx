import { useUpdateAnimeEntryProgress } from "@/api/hooks/anime_entries.hooks"
import { TVDrawer } from "@/components/tv/tv-drawer"
import { TVButton } from "@/components/tv/tv-focus"
import { tvKeyAction } from "@/components/tv/tv-native"
import { tvSize } from "@/components/tv/tv-scale"
import { createLongPressGuard, episodeListAction } from "@/lib/player/mark-watched"
import * as React from "react"
import { Platform, Text, TVFocusGuideView, useTVEventHandler, View } from "react-native"

/**
 * Garceslab Anime: "Mark as watched" / "Mark as unwatched" on an episode card
 * without playing it (docs/episode-progress.md). Hold OK on a card (or press
 * the yellow key) to open the episode's actions. Cards opt in with an
 * `actions` target; one host, mounted in the app layout, owns the drawer.
 */
export type TVEpisodeActionTarget = {
    mediaId: number
    episodeNumber: number
    /** The list progress; unknown counts as not watched. */
    progress?: number | null
    totalEpisodes?: number | null
    /** "Episode 5" or the show's name, for the drawer's title. */
    title: string
}

const targetCache = new Map<string, TVEpisodeActionTarget>()

/**
 * The same object for the same episode and progress, so memoized cards whose
 * data didn't change still skip re-rendering. Null for episodes without a
 * list number (specials, NCs) or without an AniList id.
 */
export function episodeActionTarget(
    mediaId: number | null | undefined,
    episodeNumber: number | null | undefined,
    progress: number | null | undefined,
    totalEpisodes: number | null | undefined,
    title: string,
): TVEpisodeActionTarget | undefined {
    if (!mediaId || mediaId <= 0 || !episodeNumber || episodeNumber <= 0) return undefined
    const key = `${mediaId}|${episodeNumber}|${progress ?? ""}|${totalEpisodes ?? ""}|${title}`
    let target = targetCache.get(key)
    if (!target) {
        if (targetCache.size > 2000) targetCache.clear()
        target = { mediaId, episodeNumber, progress, totalEpisodes, title }
        targetCache.set(key, target)
    }
    return target
}

let focusedTarget: TVEpisodeActionTarget | null = null
let focusedElement: Element | null = null
const longPressGuard = createLongPressGuard(() => Date.now())
/** Set by the mounted host: opens the focused card's actions. */
let openFocusedActions: ((longPress: boolean) => void) | null = null

/** For TVEpisodeCard: remembers the focused card and drops the press that ends a long press. */
export function useEpisodeCardActions(target: TVEpisodeActionTarget | undefined) {
    const targetRef = React.useRef(target)
    targetRef.current = target
    return React.useMemo(() => ({
        focus: () => {
            focusedTarget = targetRef.current ?? null
            focusedElement = Platform.OS === "web" && typeof document !== "undefined" ? document.activeElement : null
        },
        blur: () => {
            if (focusedTarget === targetRef.current) {
                focusedTarget = null
                focusedElement = null
            }
        },
        /** True when this press is the release of the long press that opened the actions. */
        ignorePress: () => longPressGuard.consume(),
        /** Magic Remote pointer: a long click (react-native-web then skips the press itself). */
        longPress: () => openFocusedActions?.(false),
    }), [])
}

/** Mounted once (TV): opens the focused card's actions and saves the progress. */
export function TVEpisodeActionsHost() {
    const [target, setTarget] = React.useState<TVEpisodeActionTarget | null>(null)
    // Kept after the drawer closes: the save's refetch of the anime needs its id.
    const [lastTarget, setLastTarget] = React.useState<TVEpisodeActionTarget | null>(null)
    const returnFocusRef = React.useRef<Element | null>(null)
    const { mutate: updateProgress, isPending } = useUpdateAnimeEntryProgress(lastTarget?.mediaId, lastTarget?.episodeNumber ?? 0, true)

    const open = React.useCallback((longPress: boolean) => {
        if (!focusedTarget) return
        // webOS: only while that card still has focus on the visible screen (not
        // under the player, where a hidden screen keeps its last focused element).
        if (Platform.OS === "web" && typeof document !== "undefined") {
            const element = focusedElement as HTMLElement | null
            if (!element || document.activeElement !== element || !element.isConnected || element.closest("[inert]")) return
        }
        if (longPress) longPressGuard.arm()
        returnFocusRef.current = focusedElement
        const next = { ...focusedTarget }
        setTarget(next)
        setLastTarget(next)
    }, [])

    React.useEffect(() => {
        openFocusedActions = open
        return () => {
            if (openFocusedActions === open) openFocusedActions = null
        }
    }, [open])

    useTVEventHandler((event) => {
        if (event.eventType === "longSelect" && tvKeyAction(event) === 1) {
            // OK released: after this key's handlers ran (the card's press, if it
            // still had focus), a later press is a new one.
            setTimeout(() => longPressGuard.reset(), 0)
            return
        }
        if (target) return
        if (event.eventType === "longSelect" && tvKeyAction(event) === 0) open(true)
        else if (event.eventType === "yellow") open(false)
    })

    const close = React.useCallback(() => {
        setTarget(null)
        const element = returnFocusRef.current as HTMLElement | null
        returnFocusRef.current = null
        // Back on the card the drawer was opened from.
        if (element && typeof element.focus === "function") requestAnimationFrame(() => element.focus())
    }, [])

    const action = target ? episodeListAction(target) : null

    return (
        <TVDrawer
            open={!!target && !!action}
            onOpenChange={(next) => {
                if (!next) close()
            }}
            title={target?.title ?? ""}
            subtitle="Episode"
            width={tvSize(650)}
        >
            {action && target ? (
                <View style={{ paddingHorizontal: tvSize(30), paddingTop: tvSize(16) }}>
                    <Text className="text-white/60" style={{ fontSize: tvSize(20), lineHeight: tvSize(28) }}>
                        {action.detail}
                    </Text>
                    {/* Margins, not gap: webOS 6 (Chromium 79) has no flexbox gap. */}
                    <TVFocusGuideView trapFocusLeft trapFocusRight style={{ flexDirection: "row", marginTop: tvSize(28) }}>
                        <TVButton
                            label={action.label}
                            variant="primary"
                            hasTVPreferredFocus
                            disabled={isPending}
                            accessibilityLabel={`${action.label}. ${action.detail}`}
                            onPress={() => {
                                updateProgress({
                                    mediaId: target.mediaId,
                                    episodeNumber: action.progress,
                                    totalEpisodes: target.totalEpisodes ?? 0,
                                })
                                close()
                            }}
                        />
                        <View style={{ marginLeft: tvSize(12) }}>
                            <TVButton label="Cancel" variant="secondary" onPress={close} />
                        </View>
                    </TVFocusGuideView>
                </View>
            ) : <View />}
        </TVDrawer>
    )
}
