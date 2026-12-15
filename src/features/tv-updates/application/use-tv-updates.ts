import {
    type InstallRequest,
    installErrorMessage,
    statusPollInterval,
    type TVUpdatesState,
    watchInstall,
} from "../domain/tv-updates.ts"
import { useTVUpdatesPorts } from "./ports-context.ts"
import { useQuery, useQueryClient } from "@tanstack/react-query"
import { atom, useAtom, useAtomValue, useSetAtom } from "jotai"
import * as React from "react"

// Garceslab Anime: the server's proxy for the self-hoster's TV updater (docs/features/tv-updates.md).
// The requests themselves are in ../infrastructure/tv-updates-api.ts, reached through the port.

/** How a failed request rejects (the API client's error shape). */
type RequestError = { error?: string; status?: number }

const STALE_MS = 5 * 60 * 1000

export type { InstallRequest }

/** Shared by the banner, "See what's new" and Settings → Updates. */
export const tvUpdateInstallAtom = atom<InstallRequest>({ phase: "idle" })

const installRequested = (request: InstallRequest) => request.phase === "sending" || request.phase === "installing"

/**
 * The TV update status, or undefined while unknown. Polled every 30 minutes and when the app
 * comes back to the foreground (visibilitychange), every 5 seconds while an install runs. A
 * server without the endpoint (404) or with no updater configured means "not-configured".
 */
export function useTVUpdates() {
    const ports = useTVUpdatesPorts()
    const serverUrl = ports.serverUrl
    const request = useAtomValue(tvUpdateInstallAtom)
    const asked = installRequested(request)
    const query = useQuery<TVUpdatesState>({
        queryKey: ["tv-updates-status", serverUrl],
        enabled: ports.supported && !!serverUrl,
        staleTime: STALE_MS,
        retry: false,
        refetchOnWindowFocus: true,
        refetchInterval: q => statusPollInterval(q.state.data, asked),
        // Not while the app is in the background: nothing would show the answer.
        refetchIntervalInBackground: false,
        queryFn: ({ signal }) => ports.fetchStatus(signal),
    })
    return query
}

/** Mounted once (the update host): ends "Installing…" when the updater reports a result. */
export function useTVUpdateInstallWatcher(state: TVUpdatesState | undefined) {
    const [request, setRequest] = useAtom(tvUpdateInstallAtom)
    React.useEffect(() => {
        if (request.phase !== "installing") return
        const next = watchInstall(state, request.requestedAt)
        if (next.phase === "failed") setRequest({ phase: "failed", error: next.error })
        else if (next.phase === "installed") setRequest({ phase: "installed" })
    }, [request, setRequest, state])
}

/** Install and "skip this build", plus the watcher that ends the "Installing…" state. */
export function useTVUpdateActions() {
    const ports = useTVUpdatesPorts()
    const queryClient = useQueryClient()
    const setRequest = useSetAtom(tvUpdateInstallAtom)
    const [skipping, setSkipping] = React.useState(false)

    const refresh = React.useCallback(() => {
        void queryClient.invalidateQueries({ queryKey: ["tv-updates-status"] })
    }, [queryClient])

    const askToInstall = React.useCallback(() => setRequest({ phase: "confirm" }), [setRequest])
    const cancel = React.useCallback(() => setRequest({ phase: "idle" }), [setRequest])

    const install = React.useCallback(() => {
        setRequest({ phase: "sending" })
        const requestedAt = Date.now()
        void ports.install()
            .then(result => {
                if (!result.ok) {
                    setRequest({ phase: "failed", error: result.error ?? "Couldn't start the update" })
                    return
                }
                setRequest({ phase: "installing", requestedAt })
                refresh()
            })
            .catch((error: RequestError) => {
                setRequest({ phase: "failed", error: installErrorMessage(error) })
            })
    }, [ports, refresh, setRequest])

    const skipBuild = React.useCallback(() => {
        if (skipping) return
        setSkipping(true)
        void ports.skipBuild()
            .then(result => {
                if (result.ok) ports.notify("info", "This build won't be offered again")
                else ports.notify("error", result.error ?? "Couldn't skip this build")
            })
            .catch((error: RequestError) => ports.notify("error", error?.error || "Couldn't skip this build"))
            .finally(() => {
                setSkipping(false)
                refresh()
            })
    }, [ports, refresh, skipping])

    return { askToInstall, cancel, install, skipBuild, skipping, refresh }
}
