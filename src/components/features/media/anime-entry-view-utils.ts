import type { Status } from "@/api/generated/types"
import type { AnimeEntryView } from "@/components/features/media/anime-entry-view-switcher"
import type { AnimeEntryLaunchView } from "@/lib/player/types"
import { getDefaultPlaybackSource, isPluginPlaybackSource } from "@/lib/default-playback-source"

type ServerStatus = Status | null | undefined

/** The TV's tab for a view: no Downloads tab, and online streaming is parked (src/parked/onlinestream). */
export function tvEntryView(view: AnimeEntryView | AnimeEntryLaunchView): AnimeEntryView {
    return view === "downloaded" || view === "onlinestream" ? "library" : view
}

export function autoEntryView(
    status: ServerStatus,
    hasLibrary: boolean,
): AnimeEntryView {
    if (hasLibrary) return "library"
    // "torrentstream" is the stream view, which streams through debrid only.
    if (status?.debridSettings?.enabled) return "torrentstream"
    return "library"
}

export function defaultEntryView(
    status: ServerStatus,
    hasLibrary: boolean,
): AnimeEntryView {
    const source = getDefaultPlaybackSource(status)

    if (!isPluginPlaybackSource(source)) {
        if (source === "library") return "library"
        if (source === "debridstream" && status?.debridSettings?.enabled) {
            return "torrentstream"
        }
    }

    return autoEntryView(status, hasLibrary)
}
