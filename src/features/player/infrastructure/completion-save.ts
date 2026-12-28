/**
 * Garceslab Anime: the app's completion save queue (completion-save-queue.ts)
 * wired to MMKV, the server and the profile session, plus the mount that sends
 * what is left on app start, on reconnection and when a profile is selected
 * (docs/features/episode-progress.md).
 */
import { buildSeaQuery } from "@/api/client/requests"
import { API_ENDPOINTS } from "@/api/generated/endpoints"
import type { Anime_Entry } from "@/api/generated/types"
import { getStoredServerUrl } from "@/atoms/server.atoms"
import { isGlobalConnected, subscribeToConnectionState } from "@/lib/connection-state"
import { getProfileSession, getProfileToken, subscribeProfileSession } from "@/lib/profile/profile-session"
import { logger } from "@/lib/utils/logger"
import { useQueryClient } from "@tanstack/react-query"
import React from "react"
import { createMMKV } from "react-native-mmkv"
import {
    type CompletionSaveQueue,
    type CompletionSaveRequest,
    type CompletionSaveScope,
    createCompletionSaveQueue,
    listHasEpisode,
} from "../domain/completion-save-queue"

const log = logger("completion-save")
const storage = createMMKV({ id: "garceslab-completion-saves" })
const QUEUE_KEY = "queue"
/** Shorter than the default 45 s: a retry follows anyway. */
const SAVE_TIMEOUT_MS = 20_000

/** The server and profile a save made now is for. */
export function currentCompletionScope(): CompletionSaveScope | null {
    const serverUrl = getStoredServerUrl()
    if (!serverUrl) return null
    return { serverUrl, profileId: getProfileSession()?.profile.id ?? null }
}

function sameScope(save: CompletionSaveScope): boolean {
    const scope = currentCompletionScope()
    return !!scope && scope.serverUrl === save.serverUrl && scope.profileId === save.profileId
}

let queue: CompletionSaveQueue | null = null

export function getCompletionSaveQueue(): CompletionSaveQueue {
    if (queue) return queue
    queue = createCompletionSaveQueue({
        load: () => storage.getString(QUEUE_KEY),
        persist: json => storage.set(QUEUE_KEY, json),
        canSend: save => isGlobalConnected() && sameScope(save),
        send: async (save) => {
            await buildSeaQuery<boolean>({
                serverUrl: save.serverUrl,
                endpoint: API_ENDPOINTS.ANIME_ENTRIES.UpdateAnimeEntryProgress.endpoint,
                method: API_ENDPOINTS.ANIME_ENTRIES.UpdateAnimeEntryProgress.methods[0],
                data: {
                    mediaId: save.mediaId,
                    malId: save.malId,
                    episodeNumber: save.episodeNumber,
                    totalEpisodes: save.totalEpisodes,
                },
                timeoutMs: SAVE_TIMEOUT_MS,
                muteError: true,
                profileToken: getProfileToken() ?? undefined,
            })
        },
        alreadyWatched: async (save) => {
            let entry: Anime_Entry | undefined
            try {
                entry = await buildSeaQuery<Anime_Entry>({
                    serverUrl: save.serverUrl,
                    endpoint: API_ENDPOINTS.ANIME_ENTRIES.GetAnimeEntry.endpoint.replace("{id}", String(save.mediaId)),
                    method: API_ENDPOINTS.ANIME_ENTRIES.GetAnimeEntry.methods[0],
                    timeoutMs: SAVE_TIMEOUT_MS,
                    muteError: true,
                    profileToken: getProfileToken() ?? undefined,
                })
            }
            catch (error) {
                // An automatic save is never sent blind (it could move the progress back): the
                // queue retries it with its backoff. A save the user asked for in an earlier run is
                // sent anyway (the same progress again changes nothing).
                if (save.auto) throw error
                return false
            }
            return listHasEpisode(entry?.listData?.progress, save.episodeNumber)
        },
        now: () => Date.now(),
        setTimer: (fn, ms) => setTimeout(fn, ms),
        clearTimer: handle => clearTimeout(handle as ReturnType<typeof setTimeout>),
        log: (level, message) => level === "info" ? log.info(message) : log.warning(message),
    })
    return queue
}

/** Queues the "watched" save of an episode for the current server and profile; null without a server. */
export function saveEpisodeCompletion(request: Omit<CompletionSaveRequest, keyof CompletionSaveScope>): string | null {
    const scope = currentCompletionScope()
    if (!scope) return null
    return getCompletionSaveQueue().save({ ...scope, ...request })
}

export function flushCompletionSaves(reason: string): void {
    void getCompletionSaveQueue().flush(reason)
}

/**
 * Mounted once in the app layout: sends the saves left from an earlier run
 * (or a failed one) on start, when the server is reachable again and when
 * their profile is selected, and refreshes the lists after a save.
 */
export function useCompletionSaveService() {
    const queryClient = useQueryClient()

    React.useEffect(() => {
        const saves = getCompletionSaveQueue()
        const unsubscribe = saves.subscribe((save, outcome) => {
            if (outcome !== "saved") return
            void queryClient.invalidateQueries({ queryKey: [API_ENDPOINTS.ANILIST.GetAnimeCollection.key] })
            void queryClient.invalidateQueries({ queryKey: [API_ENDPOINTS.ANIME_COLLECTION.GetLibraryCollection.key] })
            void queryClient.invalidateQueries({ queryKey: [API_ENDPOINTS.ANIME_ENTRIES.GetAnimeEntry.key, String(save.mediaId)] })
        })

        saves.flush("app start")

        let wasConnected = isGlobalConnected()
        const unsubscribeConnection = subscribeToConnectionState(() => {
            const connected = isGlobalConnected()
            if (connected && !wasConnected) saves.flush("reconnected")
            wasConnected = connected
        })
        let profileId = getProfileSession()?.profile.id ?? null
        const unsubscribeProfile = subscribeProfileSession(() => {
            const next = getProfileSession()?.profile.id ?? null
            if (next !== null && next !== profileId) saves.flush("profile selected")
            profileId = next
        })

        return () => {
            unsubscribe()
            unsubscribeConnection()
            unsubscribeProfile()
        }
    }, [queryClient])
}
