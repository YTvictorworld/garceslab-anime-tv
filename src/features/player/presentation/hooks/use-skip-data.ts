import type { PlayerChapter, PlayerStatus } from "@/lib/player/types"
import { chapterSegments } from "../../domain/chapter-types"
import { activeSkipSegment } from "../../domain/skip-button"
import type { MobilePlaybackSource } from "@/lib/player/types"
import { logger } from "@/lib/utils/logger"
import { toast } from "@/lib/utils/toast"
import React from "react"

interface SkipInterval {
    startTime: number
    endTime: number
}

interface SkipData {
    op: { interval: SkipInterval } | null
    ed: { interval: SkipInterval } | null
    /** Garceslab Anime: the next-episode preview chapter, for the Up next card (never skipped). */
    preview: { interval: SkipInterval } | null
}

const log = logger("skip-data")

// Garceslab Anime: chapter names are classified by src/features/player/domain/chapter-types.ts
// (Intro, OP1, Outro, Staff Credits, Preview, localised names...), not only
// "Opening"/"Ending".
function getChaptersSkipData(chapters: PlayerChapter[], duration: number): SkipData {
    const segments = chapterSegments(chapters, duration)
    return {
        op: segments.op && { interval: segments.op },
        ed: segments.ed && { interval: segments.ed },
        preview: segments.preview && { interval: segments.preview },
    }
}

interface UseSkipDataProps {
    source: MobilePlaybackSource | null
    chapters: PlayerChapter[]
    duration: number
    currentTime: number
    status: PlayerStatus
    autoSkipOpEd: boolean
    playerSeekTo: (time: number) => void
}

export function useSkipData({
    source,
    chapters,
    duration,
    currentTime,
    status,
    autoSkipOpEd,
    playerSeekTo,
}: UseSkipDataProps) {
    const lastAutoSkippedRef = React.useRef<string | null>(null)

    React.useEffect(() => {
        lastAutoSkippedRef.current = null
    }, [source?.id])

    const chapterSkip = getChaptersSkipData(chapters, duration)
    const malId = source?.media?.idMal
    const epNum = source?.episodeNumber
    // AniSkip only fills in what the chapters don't have, and only once the
    // duration is known: chapters and duration settle over the first events
    // of a load, and asking again for each of them sent several requests.
    const aniskipKey = duration > 0 && malId && epNum && !(chapterSkip.op && chapterSkip.ed) ? `${malId}/${epNum}` : null
    const [aniskip, setAniskip] = React.useState<{ key: string; data: SkipData } | null>(null)
    const aniskipFetchedRef = React.useRef<string | null>(null)

    React.useEffect(() => {
        if (!aniskipKey || aniskipFetchedRef.current === aniskipKey) return

        let active = true
        fetch(`https://api.aniskip.com/v2/skip-times/${malId}/${epNum}?types[]=ed&types[]=mixed-ed&types[]=mixed-op&types[]=op&types[]=recap&episodeLength=`)
            .then(res => res.json())
            .then(data => {
                if (!active) return
                const results = data && data.found && data.results ? data.results : []
                const aniOp = results.find((r: any) => r.skipType === "op" || r.skipType === "mixed-op")
                const aniEd = results.find((r: any) => r.skipType === "ed" || r.skipType === "mixed-ed")
                aniskipFetchedRef.current = aniskipKey
                setAniskip({
                    key: aniskipKey,
                    data: {
                        op: aniOp ? { interval: { startTime: aniOp.interval.startTime, endTime: aniOp.interval.endTime } } : null,
                        ed: aniEd ? { interval: { startTime: aniEd.interval.startTime, endTime: aniEd.interval.endTime } } : null,
                        preview: null,
                    },
                })
            })
            .catch(() => undefined)

        return () => {
            active = false
        }
    }, [aniskipKey, malId, epNum])

    const fetched = aniskip !== null && aniskip.key === `${malId}/${epNum}` ? aniskip.data : null
    const skipData: SkipData = {
        op: chapterSkip.op || fetched?.op || null,
        ed: chapterSkip.ed || fetched?.ed || null,
        preview: chapterSkip.preview,
    }

    // Which source gave the opening and the ending, logged once per episode and answer (#17).
    const opSource = chapterSkip.op ? "chapters" : fetched?.op ? "aniskip" : "none"
    const edSource = chapterSkip.ed ? "chapters" : fetched?.ed ? "aniskip" : "none"
    const previewSource = chapterSkip.preview ? "chapters" : "none"
    const aniskipState = fetched ? "answered" : aniskipKey ? "asked" : !malId ? "no MAL id" : !epNum ? "no episode number" : "not needed"
    const skipSourcesLoggedRef = React.useRef<string | null>(null)
    React.useEffect(() => {
        const key = `${source?.id}|${chapters.length}|${opSource}|${edSource}|${previewSource}|${aniskipState}`
        if (!source?.id || duration <= 0 || skipSourcesLoggedRef.current === key) return
        skipSourcesLoggedRef.current = key
        log.debug("Skip times", {
            sourceId: source.id,
            chapterNames: chapters.map(c => c.title ?? "").slice(0, 12),
            op: opSource,
            ed: edSource,
            preview: previewSource,
            aniskip: aniskipState,
        })
    }, [source?.id, duration, chapters, opSource, edSource, previewSource, aniskipState])

    React.useEffect(() => {
        if (!autoSkipOpEd) return
        if (status !== "ready" && status !== "buffering") return

        if (skipData.op) {
            const { startTime, endTime } = skipData.op.interval
            if (currentTime >= startTime && currentTime < endTime - 1.5) {
                const skipId = `op-${source?.id}-${startTime}`
                if (lastAutoSkippedRef.current !== skipId) {
                    lastAutoSkippedRef.current = skipId
                    playerSeekTo(endTime)
                    toast.info("Skipped opening intro")
                }
            }
        }

        if (skipData.ed) {
            const { startTime, endTime } = skipData.ed.interval
            if (currentTime >= startTime && currentTime < endTime - 1.5) {
                const skipId = `ed-${source?.id}-${startTime}`
                if (lastAutoSkippedRef.current !== skipId) {
                    lastAutoSkippedRef.current = skipId
                    playerSeekTo(endTime)
                    toast.info("Skipped ending outro")
                }
            }
        }
    }, [currentTime, status, skipData, autoSkipOpEd, source?.id, playerSeekTo])

    // Garceslab Anime (#81): offered for the whole opening or ending, not only its
    // first 15 seconds (src/features/player/domain/skip-button.ts).
    const activeSegment = activeSkipSegment({
        op: skipData.op?.interval,
        ed: skipData.ed?.interval,
        currentTime,
        autoSkipOpEd,
    })
    const showSkipIntro = activeSegment === "op"
    const showSkipOutro = activeSegment === "ed"

    return {
        skipData,
        showSkipIntro,
        showSkipOutro,
    }
}
