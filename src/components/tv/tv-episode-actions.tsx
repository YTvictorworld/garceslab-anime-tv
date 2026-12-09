import { API_ENDPOINTS } from "@/api/generated/endpoints"
import type { Anime_Entry } from "@/api/generated/types"
import { useUpdateAnimeEntryProgress } from "@/api/hooks/anime_entries.hooks"
import { TVDrawer } from "@/components/tv/tv-drawer"
import { TVButton } from "@/components/tv/tv-focus"
import { tvSize } from "@/components/tv/tv-scale"
import { cardOkAction, episodeListAction } from "@/lib/player/mark-watched"
import { toast } from "@/lib/utils/toast"
import { useQueryClient } from "@tanstack/react-query"
import * as React from "react"
import { Platform, Text, TVFocusGuideView, useTVEventHandler, View } from "react-native"

/**
 * Garceslab Anime: marking an episode watched or unwatched without playing it
 * (docs/features/episode-progress.md). On the anime page that is the eye button next
 * to each episode (tv-watched-eye.tsx). On a Continue watching card, where
 * Left / Right move between cards and an extra button would get in the way,
 * hold OK and let go (or press the yellow key) to open a small drawer; those
 * cards opt in with an `actions` target. One host, mounted in the app layout,
 * owns the drawer and the save.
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
/** Set by the mounted host: saves a list progress (see saveEpisodeProgress). */
let saveProgress: ((mediaId: number, totalEpisodes: number | null | undefined, progress: number, note: string | null) => Promise<boolean>) | null = null

/**
 * Saves the anime's list progress for the current profile. The anime page
 * shows it at once (the eyes and Completed badges read the entry), and the
 * server's answer refetches it. `note` is a toast for a change that covers
 * more than one episode. Resolves false when the save failed (the server's
 * error is already shown as a toast and the entry refetched), so the player's
 * eye can roll back.
 */
export function saveEpisodeProgress(mediaId: number, totalEpisodes: number | null | undefined, progress: number, note: string | null): Promise<boolean> {
    return saveProgress?.(mediaId, totalEpisodes, progress, note) ?? Promise.resolve(false)
}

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
    const { mutateAsync: updateProgress, isPending } = useUpdateAnimeEntryProgress(lastTarget?.mediaId, lastTarget?.episodeNumber ?? 0, false)
    const queryClient = useQueryClient()

    const save = React.useCallback(async (mediaId: number, totalEpisodes: number | null | undefined, progress: number, note: string | null) => {
        const entryKey = [API_ENDPOINTS.ANIME_ENTRIES.GetAnimeEntry.key, String(mediaId)]
        // Shown at once; the mutation's own optimistic update only raises progress.
        queryClient.setQueryData<Anime_Entry | undefined>(entryKey, current => current
            ? { ...current, listData: { ...(current.listData ?? {}), progress } as Anime_Entry["listData"] }
            : current)
        // mutateAsync: one answer per call, even when presses overlap (mutate's
        // own callbacks only run for the latest call).
        try {
            await updateProgress({ mediaId, episodeNumber: progress, totalEpisodes: totalEpisodes ?? 0 })
            if (note) toast.info(note)
            return true
        }
        catch {
            // buildSeaQuery already showed the server's error.
            return false
        }
        finally {
            void queryClient.invalidateQueries({ queryKey: entryKey })
        }
    }, [queryClient, updateProgress])

    React.useEffect(() => {
        saveProgress = save
        return () => {
            if (saveProgress === save) saveProgress = null
        }
    }, [save])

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
                                void save(target.mediaId, target.totalEpisodes, action.progress, null)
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
