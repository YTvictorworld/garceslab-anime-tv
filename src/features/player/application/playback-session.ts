import {
    currentPlaybackSourceAtom,
    debridStreamStateAtom,
    playerErrorAtom,
    playerLoadingMessageAtom,
    playerOpenAtom,
    streamSessionModeAtom,
    torrentStreamIsLoadedAtom,
    torrentStreamIsPreparingAtom,
    torrentStreamLoadingStateAtom,
    torrentStreamLoadingTorrentNameAtom,
    torrentStreamPendingInfoAtom,
    torrentStreamStatusAtom,
} from "@/lib/player/session-state"
import type { MobilePlaybackSource } from "@/lib/player/types"
import { logger } from "@/lib/utils/logger"
import { useRouter } from "expo-router"
import { useAtom, useSetAtom } from "jotai"
import React from "react"
import type { KeptSession, KeptStream } from "../domain/kept-stream.ts"

/*
 * Opening and closing the player: these set the playback session state that
 * the player route reads (moved from src/lib/player/session.ts, whose server
 * events are in ../infrastructure/session.ts).
 */

const log = logger("player-session")

/** The stream the player left (src/lib/player/kept-direct-stream.ts keeps it); its session isn't read here. */
type KeptDirectStream = KeptStream<MobilePlaybackSource, KeptSession>

/**
 * Start an online-stream playback session directly
 */
export function useStartOnlineStreamPlayback() {
    const [, setSource] = useAtom(currentPlaybackSourceAtom)
    const [, setPlayerOpen] = useAtom(playerOpenAtom)
    const [, setLoadingMessage] = useAtom(playerLoadingMessageAtom)
    const [, setError] = useAtom(playerErrorAtom)
    const router = useRouter()

    return React.useCallback(
        (source: MobilePlaybackSource) => {
            setError(null)
            setLoadingMessage(null)
            setSource(source)
            setPlayerOpen(true)
            router.push("/(app)/(media)/player" as never)
        },
        [router, setSource, setPlayerOpen, setLoadingMessage, setError],
    )
}

/**
 * Opens the player on the stream it left (webOS), from where it was: the
 * server streams it still, so nothing is downloaded again.
 */
export function useOpenKeptStream() {
    const setSource = useSetAtom(currentPlaybackSourceAtom)
    const setPlayerOpen = useSetAtom(playerOpenAtom)
    const setLoadingMessage = useSetAtom(playerLoadingMessageAtom)
    const setError = useSetAtom(playerErrorAtom)
    const router = useRouter()

    return React.useCallback((kept: KeptDirectStream) => {
        log.info("Resuming the kept stream", {
            mediaId: kept.mediaId,
            episodeNumber: kept.episodeNumber,
            position: Math.round(kept.position),
        })
        setError(null)
        setLoadingMessage(null)
        setSource({ ...kept.source, resumePositionSec: kept.position })
        setPlayerOpen(true)
        router.push("/(app)/(media)/player" as never)
    }, [router, setError, setLoadingMessage, setPlayerOpen, setSource])
}

/**
 * Called from the player route when it unmounts.
 */
export function useCleanupPlaybackSession() {
    const [source, setSource] = useAtom(currentPlaybackSourceAtom)
    const [, setPlayerOpen] = useAtom(playerOpenAtom)
    const [, setLoadingMessage] = useAtom(playerLoadingMessageAtom)
    const [, setError] = useAtom(playerErrorAtom)
    const [, setPendingInfo] = useAtom(torrentStreamPendingInfoAtom)
    const [, setStreamSessionMode] = useAtom(streamSessionModeAtom)
    const [, setIsPreparing] = useAtom(torrentStreamIsPreparingAtom)
    const [, setTorrentLoadingState] = useAtom(torrentStreamLoadingStateAtom)
    const [, setTorrentLoadingTorrentName] = useAtom(torrentStreamLoadingTorrentNameAtom)
    const [, setTorrentStatus] = useAtom(torrentStreamStatusAtom)
    const [, setTorrentIsLoaded] = useAtom(torrentStreamIsLoadedAtom)
    const [, setDebridStreamState] = useAtom(debridStreamStateAtom)
    const sourceRef = React.useRef(source)
    sourceRef.current = source

    return React.useCallback(() => {
            const activeSource = sourceRef.current
            setSource(null)
            setPlayerOpen(false)
            setLoadingMessage(null)
            setError(null)
            setPendingInfo(current => {
                if (current && activeSource && (current.mediaId !== activeSource.mediaId || current.episodeNumber !== activeSource.episodeNumber)) {
                    return current
                }
                return null
            })
            setStreamSessionMode(null)
            setIsPreparing(false)
            setTorrentLoadingState(null)
            setTorrentLoadingTorrentName(null)
            setTorrentStatus(null)
            setTorrentIsLoaded(false)
            setDebridStreamState(null)
        },
        [setDebridStreamState, setError, setIsPreparing, setLoadingMessage, setPendingInfo, setPlayerOpen, setSource, setStreamSessionMode,
            setTorrentIsLoaded, setTorrentLoadingState, setTorrentLoadingTorrentName, setTorrentStatus])
}
