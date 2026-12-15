import type { TVUpdatesState } from "../domain/tv-updates.ts"

/** The answer to install and "skip this build": ok, or the updater's error. */
export type TVUpdateActionResult = { ok: boolean; error: string | null }

/**
 * What TV updates need from outside the feature, as plain values and
 * functions (no React Query). src/composition/providers/tv-updates-provider.tsx
 * puts the app's implementation in the feature's context (ports-context.ts); a
 * test puts a fake one.
 */
export type TVUpdatesPorts = {
    /**
     * Whether this build shows any update UI: the updater installs over webOS
     * Developer Mode, so only the LG build does.
     */
    supported: boolean
    /** The server asked: part of the status cache key. Nothing is asked while it is empty. */
    serverUrl: string | null | undefined
    /**
     * The update status (GET /api/v1/tv-updates/status). A server without the
     * route (404) or without an updater answers "not-configured"; other errors
     * reject with `{ error?, status? }`.
     */
    fetchStatus(signal?: AbortSignal): Promise<TVUpdatesState>
    /** Asks the updater to install the pending build (POST /api/v1/tv-updates/install). Rejects like fetchStatus. */
    install(): Promise<TVUpdateActionResult>
    /** Tells the updater to drop the pending build (POST /api/v1/tv-updates/later). Rejects like fetchStatus. */
    skipBuild(): Promise<TVUpdateActionResult>
    /** A short message on screen (the result of "skip this build"). */
    notify(kind: "info" | "error", message: string): void
}
