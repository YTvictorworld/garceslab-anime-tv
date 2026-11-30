import { useUpdateAnimeEntryProgress } from "@/api/hooks/anime_entries.hooks"
import { TVDrawer } from "@/components/tv/tv-drawer"
import { TVButton } from "@/components/tv/tv-focus"
import { tvSize } from "@/components/tv/tv-scale"
import { cardOkAction, episodeListAction } from "@/lib/player/mark-watched"
import * as React from "react"
import { Platform, Text, TVFocusGuideView, useTVEventHandler, View } from "react-native"

/**
 * Garceslab Anime: "Mark as watched" / "Mark as unwatched" on an episode card
 * without playing it (docs/episode-progress.md). Hold OK on a card and let
 * go (or press the yellow key) to open the episode's actions. Cards opt in with an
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
/** Set by the mounted host: opens the focused card's actions. */
let openFocusedActions: (() => void) | null = null

/** For TVEpisodeCard: remembers the focused card (OK and the yellow key act on it). */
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
        /** Magic Remote pointer: a long click (react-native-web then skips the press itself). */
        longPress: () => openFocusedActions?.(),
    }), [])
}

/** Mounted once (TV): opens the focused card's actions and saves the progress. */
export function TVEpisodeActionsHost() {
    const [target, setTarget] = React.useState<TVEpisodeActionTarget | null>(null)
    // Kept after the drawer closes: the save's refetch of the anime needs its id.
    const [lastTarget, setLastTarget] = React.useState<TVEpisodeActionTarget | null>(null)
    const returnFocusRef = React.useRef<Element | null>(null)
    const { mutate: updateProgress, isPending } = useUpdateAnimeEntryProgress(lastTarget?.mediaId, lastTarget?.episodeNumber ?? 0, true)

    const open = React.useCallback(() => {
        if (!focusedTarget) return
        // webOS: only while that card still has focus on the visible screen (not
        // under the player, where a hidden screen keeps its last focused element).
        if (Platform.OS === "web" && typeof document !== "undefined") {
            const element = focusedElement as HTMLElement | null
            if (!element || document.activeElement !== element || !element.isConnected || element.closest("[inert]")) return
        }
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

    const openRef = React.useRef(false)
    openRef.current = !!target

    useTVEventHandler((event) => {
        if (!openRef.current && event.eventType === "yellow") open()
    })

    // webOS: OK on a card with actions. The cards are <button>s, which the
    // browser clicks on key down and on every repeat while OK is held, so OK
    // is taken here (remote.ts, registered earlier, still sees it) and decided
    // on release: a tap clicks the card as before, a hold opens its actions.
    // Opening on release also keeps the release away from the drawer's buttons.
    React.useEffect(() => {
        if (Platform.OS !== "web" || typeof window === "undefined") return
        let held: { element: HTMLElement; repeats: number } | null = null
        const isOk = (event: KeyboardEvent) => event.key === "Enter" || event.keyCode === 13
        const onKeyDown = (event: KeyboardEvent) => {
            if (!isOk(event)) return
            const element = document.activeElement as HTMLElement | null
            if (!held) {
                if (event.repeat || openRef.current || !focusedTarget || !element || element !== focusedElement) return
                // A hidden screen (under the player) keeps its last focused card.
                if (element.closest("[inert]")) return
                held = { element, repeats: 0 }
            } else if (held.element !== element) {
                return
            } else if (event.repeat) {
                held.repeats += 1
            }
            event.preventDefault()
            event.stopPropagation()
        }
        const onKeyUp = (event: KeyboardEvent) => {
            if (!isOk(event) || !held) return
            const { element, repeats } = held
            held = null
            event.preventDefault()
            event.stopPropagation()
            if (cardOkAction(repeats) === "actions") open()
            else if (element.isConnected) element.click()
        }
        const onBlur = () => {
            held = null
        }
        window.addEventListener("keydown", onKeyDown, true)
        window.addEventListener("keyup", onKeyUp, true)
        window.addEventListener("blur", onBlur)
        return () => {
            window.removeEventListener("keydown", onKeyDown, true)
            window.removeEventListener("keyup", onKeyUp, true)
            window.removeEventListener("blur", onBlur)
        }
    }, [open])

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
