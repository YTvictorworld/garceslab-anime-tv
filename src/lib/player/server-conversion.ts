import { buildSeaQuery } from "@/api/client/requests"
import { getStoredServerUrl } from "@/atoms/server.atoms"
import { logger } from "@/lib/utils/logger"
import { getDeviceInfo } from "@/lib/webos/device-info"
import { subscribeWsMessage } from "@/api/components/websocket-hub"
import { toast } from "@/lib/utils/toast"
import React from "react"
import { Platform } from "react-native"
import { CONVERSION_KEEPALIVE_MS, OCR_EVENT, OcrTrackSet, tvClientProfile, type TVClientProfile } from "@/features/direct-play"
import type { MobilePlaybackSource } from "./types"

/**
 * Garceslab Anime (#100, PR 3): the TV's requests for the server's video
 * conversion. Whether the server can decide how the TV plays a release
 * (server PR #376: `GET /api/v1/playback/network` answers only there), the
 * TV's capability profile for a debrid start, and the playback session of a
 * converted stream (kept alive while it plays, ended when the player leaves).
 */

const log = logger("server-conversion")

const TIMEOUT_MS = 8_000

/** Per server URL: whether it decides how the TV plays a release (a request in flight shares its answer). */
const probes = new Map<string, Promise<boolean>>()
const answers = new Map<string, boolean>()

/** Asks the server once whether it has the playback decision (and the conversion behind it). */
export function probeServerConversion(serverUrl: string | null | undefined = getStoredServerUrl()): Promise<boolean> {
    if (!serverUrl || Platform.OS !== "web") return Promise.resolve(false)
    const running = probes.get(serverUrl)
    if (running) return running
    const probe = buildSeaQuery<{ network?: string }>({
        serverUrl,
        endpoint: "/api/v1/playback/network",
        method: "GET",
        muteError: true,
        timeoutMs: TIMEOUT_MS,
    }).then(
        answer => typeof answer?.network === "string",
        () => false,
    ).then((converts) => {
        answers.set(serverUrl, converts)
        log.info("The server's playback decision", { available: converts })
        // A failed check (server down) is asked again next time.
        if (!converts) probes.delete(serverUrl)
        return converts
    })
    probes.set(serverUrl, probe)
    return probe
}

/** The last answer for the current server (false until known). */
export function serverConvertsForTV(): boolean {
    const serverUrl = getStoredServerUrl()
    return !!serverUrl && answers.get(serverUrl) === true
}

let model: string | undefined
if (Platform.OS === "web") void getDeviceInfo().then((info) => {
    model = info.model
})

/** The profile a debrid start sends from the TV (webOS only; other platforms send none). */
export function debridClientProfile(): TVClientProfile | undefined {
    return Platform.OS === "web" ? tvClientProfile(model) : undefined
}

/** A converted stream's playback session: checked in while it plays (or it ends after 60 s without requests). */
export function keepConversionSessionAlive(serverUrl: string, sessionId: string): Promise<{ notice?: string; reasons?: string[] } | undefined> {
    return buildSeaQuery<{ notice?: string; reasons?: string[] }>({
        serverUrl,
        endpoint: `/api/v1/playback/sessions/${encodeURIComponent(sessionId)}`,
        method: "GET",
        muteError: true,
        timeoutMs: TIMEOUT_MS,
    })
}

/** The player left a converted stream: the server stops converting it. */
export function endConversionSession(serverUrl: string, sessionId: string) {
    void buildSeaQuery<boolean>({
        serverUrl,
        endpoint: `/api/v1/playback/sessions/${encodeURIComponent(sessionId)}`,
        method: "DELETE",
        muteError: true,
        timeoutMs: TIMEOUT_MS,
    }).catch(error => log.warning("Could not end the conversion session", error))
}

/** The OCR tracks (text read from image subtitles) of the TV's playback: its session's, or its direct play's. */
export function fetchOcrTracks(serverUrl: string, sessionId: string | null) {
    return buildSeaQuery<unknown>({
        serverUrl,
        endpoint: "/api/v1/playback/ocr",
        method: "GET",
        params: sessionId ? { session: sessionId, content: 1 } : { content: 1 },
        muteError: true,
        timeoutMs: TIMEOUT_MS,
    })
}

/**
 * A converted stream's playback session (#100), kept alive while the player shows it: the
 * server ends a session after 60 s without requests, and the TV's own HLS player may stop
 * fetching while paused. Its notice (a lower quality the server stepped down to, say) is shown
 * once. When the player leaves, the server ends the session on the player's end event, or 60 s
 * later.
 */
export function useConversionSessionKeepalive(source: MobilePlaybackSource | null) {
    const sessionId = source?.streamKind === "hls" ? source.directStreamPlaybackId : undefined
    const serverUrl = source ? serverUrlOf(source.url) : null
    React.useEffect(() => {
        if (!sessionId || !serverUrl) return
        let noticeShown = false
        const check = () => keepConversionSessionAlive(serverUrl, sessionId).then((session) => {
            if (!noticeShown && session?.notice) {
                noticeShown = true
                toast.info(session.notice, { visibilityTime: 6000 })
            }
        }, error => log.warning("The conversion session didn't answer", error))
        void check()
        const timer = setInterval(() => void check(), CONVERSION_KEEPALIVE_MS)
        return () => clearInterval(timer)
    }, [serverUrl, sessionId])
}

/**
 * The OCR tracks (text read from image subtitles) of a playback, added to the player as they
 * become ready: a converted stream's (by its session), or direct play's. Only on a server
 * with the conversion; null otherwise.
 */
export function useOcrTracks(source: MobilePlaybackSource | null): OcrTrackSet | null {
    const latest = React.useRef(source)
    latest.current = source
    // Decided once per playback: a set made later would change the player's source and reload it.
    const set = React.useMemo(() => {
        const current = latest.current
        if (!current) return null
        const sessionId = current.streamKind === "hls" ? current.directStreamPlaybackId ?? null : null
        if (!(current.directPlay || sessionId) || !serverConvertsForTV()) return null
        const serverUrl = serverUrlOf(current.url) ?? getStoredServerUrl()
        if (!serverUrl) return null
        return new OcrTrackSet({
            fetchTracks: () => fetchOcrTracks(serverUrl, sessionId),
            setTimer: (fn, ms) => setTimeout(fn, ms),
            clearTimer: handle => clearTimeout(handle as ReturnType<typeof setTimeout>),
            log: (message, detail) => log.warning(message, detail),
        })
    }, [source?.id])
    React.useEffect(() => {
        if (!set) return
        set.start()
        const unsubscribe = subscribeWsMessage((message) => {
            if (message.type === OCR_EVENT) set.onEvent()
        })
        return () => {
            unsubscribe()
            set.stop()
        }
    }, [set])
    return set
}

/** The server part of a server URL (a debrid link is not one: null). */
function serverUrlOf(url: string): string | null {
    const index = url.indexOf("/api/v1/")
    return index < 0 ? null : url.slice(0, index)
}
