import {
    DeleteAnilistListEntry_Variables,
    EditAnilistListEntry_Variables,
    UpdateAnimeEntryProgress_Variables,
} from "@/api/generated/endpoint.types"
import { API_ENDPOINTS } from "@/api/generated/endpoints"
import { useServerUrl } from "@/atoms/server.atoms"
import { getConnectionSnapshot, subscribeToConnectionState } from "@/lib/connection-state"
import { syncManualOfflineConnectionState } from "@/lib/connection-state"
import { manualOfflineModeAtom } from "@/lib/offline/manual-offline-mode"
import { enqueueMutation, getPendingMutationCount, type PendingMutationConflictGuard } from "@/lib/offline/mutation-queue"
import { toast } from "@/lib/utils/toast"
import { useAtom } from "jotai"
import { useAtomValue } from "jotai"
import { type SetStateAction, useCallback, useMemo, useSyncExternalStore } from "react"
import { createMMKV } from "react-native-mmkv"

////////////////////////// External store subscription for reactive updates

const changeNotifier = createMMKV({ id: "seanime-offline-notifier" })
const NOTIFIER_KEY = "rev"

function notifyChange(): void {
    // bump a revision counter so subscribers re-render
    const rev = changeNotifier.getNumber(NOTIFIER_KEY) ?? 0
    changeNotifier.set(NOTIFIER_KEY, rev + 1)
}

function subscribeToChanges(callback: () => void): () => void {
    const listener = changeNotifier.addOnValueChangedListener((key) => {
        if (key === NOTIFIER_KEY) callback()
    })
    return () => listener.remove()
}

function getRevision(): number {
    return changeNotifier.getNumber(NOTIFIER_KEY) ?? 0
}

function useConnectionSnapshot() {
    return useSyncExternalStore(subscribeToConnectionState, getConnectionSnapshot)
}

function getEffectiveConnectionState({
    hasServerUrl,
    manualOffline,
    hasNetwork,
    serverReachability,
}: {
    hasServerUrl: boolean
    manualOffline: boolean
    hasNetwork: boolean
    serverReachability: ReturnType<typeof getConnectionSnapshot>["serverReachability"]
}): "idle" | "connecting" | "connected" | "disconnected" {
    if (!hasServerUrl) return "idle"
    if (manualOffline) return "disconnected"
    if (!hasNetwork || serverReachability === "unreachable") return "disconnected"
    if (serverReachability === "reachable") return "connected"
    return "connecting"
}

////////////////////////// Hooks

/**
 * Get the number of pending offline mutations.
 * Reactively updates when the queue changes.
 */
export function usePendingMutationCount(): number {
    const rev = useSyncExternalStore(subscribeToChanges, getRevision)
    return useMemo(() => {
        void rev
        return getPendingMutationCount()
    }, [rev])
}

/**
 * Whether the app should keep treating the server as available.
 * Returns false only when offline is explicit or reachability has been confirmed as lost.
 */
export function useIsServerConnected(): boolean {
    const serverUrl = useServerUrl()
    const manualOffline = useAtomValue(manualOfflineModeAtom)
    const connectionSnapshot = useConnectionSnapshot()

    const connectionState = getEffectiveConnectionState({
        hasServerUrl: Boolean(serverUrl),
        manualOffline,
        hasNetwork: connectionSnapshot.hasNetwork,
        serverReachability: connectionSnapshot.serverReachability,
    })

    return connectionState !== "idle" && connectionState !== "disconnected"
}

export function useServerConnectionState(): "idle" | "connecting" | "connected" | "disconnected" {
    const serverUrl = useServerUrl()
    const manualOffline = useAtomValue(manualOfflineModeAtom)
    const connectionSnapshot = useConnectionSnapshot()

    return getEffectiveConnectionState({
        hasServerUrl: Boolean(serverUrl),
        manualOffline,
        hasNetwork: connectionSnapshot.hasNetwork,
        serverReachability: connectionSnapshot.serverReachability,
    })
}

export function useManualOfflineMode() {
    const [manualOffline, setManualOffline] = useAtom(manualOfflineModeAtom)

    const setManualOfflineMode = useCallback((nextValue: SetStateAction<boolean>) => {
        const resolvedValue = typeof nextValue === "function"
            ? nextValue(manualOffline)
            : nextValue

        setManualOffline(resolvedValue)
        syncManualOfflineConnectionState()
    }, [manualOffline, setManualOffline])

    return [manualOffline, setManualOfflineMode] as const
}

/**
 * Queue an offline-aware progress update.
 * If connected, this returns false and the caller should use the normal mutation.
 * If disconnected, this queues the mutation and returns true.
 */
export function useOfflineProgressUpdate() {
    const isConnected = useIsServerConnected()

    return useCallback(
        (variables: UpdateAnimeEntryProgress_Variables, conflictGuard?: PendingMutationConflictGuard): boolean => {
            if (isConnected) return false

            enqueueMutation(
                API_ENDPOINTS.ANIME_ENTRIES.UpdateAnimeEntryProgress.endpoint,
                API_ENDPOINTS.ANIME_ENTRIES.UpdateAnimeEntryProgress.methods[0],
                variables,
                conflictGuard,
            )
            notifyChange()
            toast.info("Progress update queued for sync")
            return true
        },
        [isConnected],
    )
}

/**
 * Queue an offline-aware list entry edit.
 * If connected, returns false and the caller should use the normal mutation.
 * If disconnected, queues the mutation and returns true.
 */
export function useOfflineListEntryEdit() {
    const isConnected = useIsServerConnected()

    return useCallback(
        (variables: EditAnilistListEntry_Variables, conflictGuard?: PendingMutationConflictGuard): boolean => {
            if (isConnected) return false

            enqueueMutation(
                API_ENDPOINTS.ANILIST.EditAnilistListEntry.endpoint,
                API_ENDPOINTS.ANILIST.EditAnilistListEntry.methods[0],
                variables,
                conflictGuard,
            )
            notifyChange()
            toast.info("List update queued for sync")
            return true
        },
        [isConnected],
    )
}

/**
 * Queue an offline-aware list entry deletion.
 * If connected, returns false and the caller should use the normal mutation.
 * If disconnected, queues the mutation and returns true.
 */
export function useOfflineListEntryDelete() {
    const isConnected = useIsServerConnected()

    return useCallback(
        (variables: DeleteAnilistListEntry_Variables, conflictGuard?: PendingMutationConflictGuard): boolean => {
            if (isConnected) return false

            enqueueMutation(
                API_ENDPOINTS.ANILIST.DeleteAnilistListEntry.endpoint,
                API_ENDPOINTS.ANILIST.DeleteAnilistListEntry.methods[0],
                variables,
                conflictGuard,
            )
            notifyChange()
            toast.info("List deletion queued for sync")
            return true
        },
        [isConnected],
    )
}

