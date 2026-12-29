import { buildSeaQuery } from "@/api/client/requests"
import { API_ENDPOINTS } from "@/api/generated/endpoints"
import { getServerAuthHeaders } from "@/api/client/server-auth"
import { getStoredServerUrl } from "@/atoms/server.atoms"
import { isGlobalConnected, subscribeToConnectionState } from "@/lib/connection-state"
import { logger } from "@/lib/utils/logger"
import { getDeviceInfo } from "@/lib/webos/device-info"
import { subscribeWsMessage } from "@/api/components/websocket-hub"
import { toast } from "@/lib/utils/toast"
import React from "react"
import { Platform } from "react-native"
import {
    CONVERSION_KEEPALIVE_MS,
    FORCED_CONVERSION,
    isWebOSSimulatorDevice,
    simulatorClientProfile,
    simulatorStartPlayback,
    type ConversionAudioTrack,
    conversionAudioTracks,
    type ConversionSessionAnswer,
    isSessionEnded,
    OCR_EVENT,
    type OcrEvent,
    OcrTrackSet,
    playUrlAfterAudioChange,
    probeStillValid,
    statusServerConversion,
    tvClientProfile,
    type TVClientProfile,
} from "@/features/direct-play"
import { serverErrorText } from "@/shared/utils/server-errors"
import type { MobilePlaybackSource } from "./types"
import { currentTVPlatform } from "@/lib/webos/tizen-platform"
import { takeRelayAudioTrack, takeRelayForceConversion } from "./direct-play-mode"
import { streamPlaybackType } from "./direct-stream"

/**
 * Garceslab Anime (#100, PR 3): the TV's requests for the server's video
 * conversion. Whether the server can decide how the TV plays a release
 * (server PR #376: the status's `capabilities.serverConversion`; older status
 * answers: `GET /api/v1/playback/network` answers only there), the
 * TV's capability profile for a debrid start, and the playback session of a
 * converted stream (kept alive while it plays, ended when the player leaves).
 */

const log = logger("server-conversion")

const TIMEOUT_MS = 8_000

/** Per server URL: whether it decides how the TV plays a release (a request in flight shares its answer). */
const probes = new Map<string, { answer: Promise<boolean>; at: number; settled?: boolean }>()
const answers = new Map<string, boolean>()

// The server may have been updated (or rolled back) while the TV couldn't reach it.
let wasConnected = isGlobalConnected()
subscribeToConnectionState(() => {
    const connected = isGlobalConnected()
    if (connected && !wasConnected) probes.clear()
    wasConnected = connected
})

/** Asks the server whether it has the playback decision (and the conversion behind it); the answer is kept a while. */
export function probeServerConversion(serverUrl: string | null | undefined = getStoredServerUrl(), now = Date.now()): Promise<boolean> {
    if (!serverUrl || Platform.OS !== "web") return Promise.resolve(false)
    const known = probes.get(serverUrl)
    if (known) {
        if (probeStillValid(known.settled, now - known.at)) return known.answer
    }
    // The status says it (server #376: capabilities.serverConversion); an older status doesn't,
    // and the playback route answering is the sign then.
    const probe = buildSeaQuery<unknown>({
        serverUrl,
        endpoint: API_ENDPOINTS.STATUS.GetStatus.endpoint,
        method: "GET",
        muteError: true,
        timeoutMs: TIMEOUT_MS,
    }).then(status => statusServerConversion(status), () => null).then(said => said ?? buildSeaQuery<{ network?: string }>({
        serverUrl,
        endpoint: "/api/v1/playback/network",
        method: "GET",
        muteError: true,
        timeoutMs: TIMEOUT_MS,
    }).then(
        answer => typeof answer?.network === "string",
        () => false,
    )).then((converts) => {
        // The last answer stays usable while a new check runs.
        answers.set(serverUrl, converts)
        const entry = probes.get(serverUrl)
        if (entry?.answer === probe) entry.settled = converts
        log.info("The server's playback decision", { available: converts })
        return converts
    })
    probes.set(serverUrl, { answer: probe, at: now })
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

/** Running in LG's webOS TV Simulator on a computer (never on a TV). */
export function inWebOSSimulator(): boolean {
    if (Platform.OS !== "web" || typeof window === "undefined") return false
    const system = window as unknown as { PalmSystem?: { deviceInfo?: unknown }; webOSSystem?: { deviceInfo?: unknown } }
    return isWebOSSimulatorDevice({
        userAgent: typeof navigator !== "undefined" ? navigator.userAgent : undefined,
        deviceInfo: system.webOSSystem?.deviceInfo ?? system.PalmSystem?.deviceInfo,
    })
}

/**
 * The profile a debrid start sends: LG webOS's preset from a TV, a declared browser profile from
 * the simulator (Samsung Tizen and other platforms send none).
 */
export function debridClientProfile(): TVClientProfile | ReturnType<typeof simulatorClientProfile> | undefined {
    if (Platform.OS !== "web" || currentTVPlatform() !== "webos") return undefined
    return inWebOSSimulator() ? simulatorClientProfile() : tvClientProfile(model)
}

/**
 * How a debrid start plays (consumes a pending "via server"), with the TV's profile and, for
 * the server's decision, the audio track in the profile's language.
 */
export function debridStartPlayback(): {
    playbackType: ReturnType<typeof streamPlaybackType>
    clientProfile?: TVClientProfile | ReturnType<typeof simulatorClientProfile>
    audioTrack?: number
    quality?: string
    originalStalled?: boolean
} {
    // The simulator can't play the link's MKV: with a converting server it always asks for the
    // server's decision (which repackages or converts it to HLS).
    const playbackType = simulatorStartPlayback(streamPlaybackType("debrid"), { simulator: inWebOSSimulator(), serverConverts: serverConvertsForTV() })
    const audioTrack = playbackType === "browser" ? takeRelayAudioTrack() : undefined
    const force = playbackType === "browser" && takeRelayForceConversion()
    return {
        playbackType,
        clientProfile: debridClientProfile(),
        ...(audioTrack !== undefined ? { audioTrack } : {}),
        ...(force ? FORCED_CONVERSION : {}),
    }
}

/**
 * The TV couldn't decode what the server sent: the player asks for a converted stream once per
 * episode (set by the player screen; returns whether it took it).
 */
let forcedConversionHandler: ((source: MobilePlaybackSource) => boolean) | null = null

export function setForcedConversionHandler(handler: ((source: MobilePlaybackSource) => boolean) | null) {
    forcedConversionHandler = handler
}

export function requestForcedConversion(source: MobilePlaybackSource): boolean {
    return forcedConversionHandler?.(source) ?? false
}

/** A converted stream's playback session: checked in while it plays (or it ends after 60 s without requests). */
export function keepConversionSessionAlive(serverUrl: string, sessionId: string): Promise<ConversionSessionAnswer | undefined> {
    return buildSeaQuery<ConversionSessionAnswer>({
        serverUrl,
        endpoint: `/api/v1/playback/sessions/${encodeURIComponent(sessionId)}`,
        method: "GET",
        muteError: true,
        timeoutMs: TIMEOUT_MS,
    })
}

/** Another audio track for a converted stream: the server decides again (the answer has the new link). */
export function changeConversionAudio(serverUrl: string, sessionId: string, audioTrack: number): Promise<ConversionSessionAnswer | undefined> {
    return buildSeaQuery<ConversionSessionAnswer>({
        serverUrl,
        endpoint: `/api/v1/playback/sessions/${encodeURIComponent(sessionId)}`,
        method: "PATCH",
        data: { audioTrack },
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

/** The OCR tracks (text read from image subtitles) of the TV's playback, without their text: its session's, or its direct play's. */
export function fetchOcrTracks(serverUrl: string, sessionId: string | null) {
    return buildSeaQuery<unknown>({
        serverUrl,
        endpoint: "/api/v1/playback/ocr",
        method: "GET",
        params: sessionId ? { session: sessionId } : undefined,
        muteError: true,
        timeoutMs: TIMEOUT_MS,
    })
}

/** A ready OCR track's text (SRT; the route answers the file, not JSON). */
export async function fetchOcrTrackText(serverUrl: string, sessionId: string | null, id: string): Promise<string> {
    const url = new URL(`${serverUrl}/api/v1/playback/ocr/${encodeURIComponent(id)}`)
    if (sessionId) url.searchParams.set("session", sessionId)
    const controller = new AbortController()
    const timer = setTimeout(() => controller.abort(), TIMEOUT_MS)
    try {
        const response = await fetch(url.toString(), { headers: getServerAuthHeaders(), signal: controller.signal })
        if (!response.ok) throw Object.assign(new Error(`OCR track: HTTP ${response.status}`), { status: response.status })
        return await response.text()
    } finally {
        clearTimeout(timer)
    }
}

/** What the player's plan takes from a converted stream's session. */
export type ConversionSessionPlan = {
    /** The playlist to load instead of the source's (after another audio track was chosen), and where. */
    url?: string
    startPosition?: number
    /** The file's audio tracks; choosing one asks the server again (`PATCH`). */
    serverAudio?: { tracks: ConversionAudioTrack[]; select: (track: number, positionSec: number) => void }
}

/**
 * A converted stream's playback session (#100) while the player shows it: checked in every
 * 30 s (the server ends a session after 60 s without requests, and the TV's own HLS player may
 * stop fetching while paused), its notice shown once, its audio tracks offered in the player
 * (choosing one asks the server to decide again and loads the new playlist where it was), and
 * ended when the player leaves. A session the server says is over stops the checks and says so.
 */
export function useConversionSession(source: MobilePlaybackSource | null): ConversionSessionPlan | null {
    const sessionId = source?.streamKind === "hls" ? source.directStreamPlaybackId : undefined
    const serverUrl = source ? serverUrlOf(source.url) : null
    const [answer, setAnswer] = React.useState<{ sessionId: string; value: ConversionSessionAnswer } | null>(null)
    const [override, setOverride] = React.useState<{ sessionId: string; url: string; startPosition: number } | null>(null)
    const currentUrl = React.useRef<string | null>(null)
    currentUrl.current = override && override.sessionId === sessionId ? override.url : source?.url ?? null

    React.useEffect(() => {
        if (!sessionId || !serverUrl) return
        let noticeShown = false
        let ended = false
        let timer: ReturnType<typeof setInterval> | null = null
        const check = () => keepConversionSessionAlive(serverUrl, sessionId).then((value) => {
            if (ended || !value) return
            setAnswer(current => sameAudio(current?.value, value) && current?.sessionId === sessionId ? current : { sessionId, value })
            if (!noticeShown && value.notice) {
                noticeShown = true
                toast.info(value.notice, { visibilityTime: 6000 })
            }
        }, (error: unknown) => {
            if (ended || !isSessionEnded(error)) {
                log.warning("The conversion session didn't answer", error)
                return
            }
            ended = true
            if (timer !== null) clearInterval(timer)
            log.warning("The server ended the conversion session")
            toast.error(serverErrorText(error, "This playback ended. Press play again."), { visibilityTime: 6000 })
        })
        void check()
        timer = setInterval(() => void check(), CONVERSION_KEEPALIVE_MS)
        return () => {
            if (timer !== null) clearInterval(timer)
            // The player left: the server stops converting now rather than 60 s later. A check still
            // on its way says nothing after this (a late "ended" isn't news any more).
            const wasEnded = ended
            ended = true
            if (!wasEnded) endConversionSession(serverUrl, sessionId)
        }
    }, [serverUrl, sessionId])

    const select = React.useCallback((track: number, positionSec: number) => {
        if (!sessionId || !serverUrl) return
        void changeConversionAudio(serverUrl, sessionId, track).then((value) => {
            if (!value) return
            setAnswer({ sessionId, value })
            const url = playUrlAfterAudioChange(serverUrl, currentUrl.current ?? "", value.playUrl, track)
            log.info("Another audio track for the converted stream", { track })
            setOverride({ sessionId, url, startPosition: Math.max(0, positionSec) })
        }, (error: unknown) => {
            log.warning("Could not change the converted stream's audio track", error)
            toast.error(serverErrorText(error, "Couldn't switch the audio track."), { visibilityTime: 5000 })
        })
    }, [serverUrl, sessionId])

    return React.useMemo(() => {
        if (!sessionId) return null
        const value = answer?.sessionId === sessionId ? answer.value : null
        const moved = override?.sessionId === sessionId ? override : null
        const tracks = conversionAudioTracks(value)
        return {
            url: moved?.url,
            startPosition: moved?.startPosition,
            serverAudio: tracks.length > 0 ? { tracks, select } : undefined,
        }
    }, [answer, override, select, sessionId])
}

function sameAudio(a: ConversionSessionAnswer | undefined, b: ConversionSessionAnswer): boolean {
    return !!a && a.audio?.track === b.audio?.track && (a.audioTracks?.length ?? 0) === (b.audioTracks?.length ?? 0)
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
        if (!(current.directPlay || sessionId)) return null
        const serverUrl = serverUrlOf(current.url) ?? getStoredServerUrl()
        if (!serverUrl) return null
        // Made for every playback that can have OCR tracks, so the plan never changes for it; the
        // first request waits for the server check (an older server gets none).
        return new OcrTrackSet({
            enabled: () => probeServerConversion(serverUrl),
            fetchTracks: () => fetchOcrTracks(serverUrl, sessionId),
            fetchTrackText: id => fetchOcrTrackText(serverUrl, sessionId, id),
            setTimer: (fn, ms) => setTimeout(fn, ms),
            clearTimer: handle => clearTimeout(handle as ReturnType<typeof setTimeout>),
            log: (message, detail) => log.warning(message, detail),
        })
    }, [source?.id])
    React.useEffect(() => {
        if (!set) return
        set.start()
        const unsubscribe = subscribeWsMessage((message) => {
            if (message.type === OCR_EVENT) set.onEvent(message.payload as OcrEvent)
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
