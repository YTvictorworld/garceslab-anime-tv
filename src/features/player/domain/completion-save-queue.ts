/**
 * Garceslab Anime: the "episode watched" saves (update-progress when playback
 * crosses 85 %), sent until the server confirms them. A save that fails while
 * online is retried with backoff during the session, again when the player is
 * left (Back, Stop, next episode, background) and on the next app start, from
 * a persisted queue. One episode of one profile is one entry, and an entry has
 * at most one request in flight, so an episode is saved once.
 *
 * An automatic save (playback reached the credits or 85 %) is checked against
 * the list before every send and dropped when the list already has the
 * episode, so a rewatch of an earlier episode never moves the progress back.
 *
 * Free of React Native so it can be unit tested; completion-save.ts wires it
 * to MMKV, the server and the profile session (docs/features/episode-progress.md).
 */

/** Where a save goes: the server, and the profile it is for (null without profiles). */
export type CompletionSaveScope = {
    serverUrl: string
    profileId: number | null
}

export type CompletionSaveRequest = CompletionSaveScope & {
    mediaId: number
    malId?: number
    episodeNumber: number
    totalEpisodes: number
    /** The automatic save (not "Mark as watched and continue"): never sent when the list already has the episode. */
    auto?: boolean
}

export type PendingCompletionSave = CompletionSaveRequest & {
    key: string
    /** Epoch ms when it was first requested. */
    createdAt: number
    /** Requests sent so far, over every app run. */
    attempts: number
    lastError?: string
}

export type CompletionSaveOutcome = "saved" | "already-watched" | "dropped"

export type CompletionSaveError = { status?: number; message: string }

export type CompletionSaveDeps = {
    /** The persisted queue (JSON), or nothing. */
    load: () => string | null | undefined
    persist: (json: string) => void
    /** Sends update-progress; throws (with `status` when the server answered) on failure. */
    send: (save: PendingCompletionSave) => Promise<void>
    /** Online, on the same server and with the same profile selected. */
    canSend: (save: PendingCompletionSave) => boolean
    /**
     * Whether the profile's list already has the episode, so the save would
     * only move the progress back: asked before every send of an automatic
     * save, and before the first send of a save from an earlier app run
     * (watched since, maybe on another device).
     */
    alreadyWatched?: (save: PendingCompletionSave) => Promise<boolean>
    now: () => number
    setTimer: (fn: () => void, ms: number) => unknown
    clearTimer: (handle: unknown) => void
    log?: (level: "info" | "warning", message: string) => void
}

/** Waits after the 1st, 2nd, ... failed request of this run; the last one repeats. */
export const COMPLETION_RETRY_DELAYS_MS = [2_000, 5_000, 15_000, 30_000, 60_000] as const
/** Timed retries in one app run; after that only leaving the player, reconnecting or the next start try again. */
export const COMPLETION_RETRIES_PER_RUN = 8
/** Requests over every run before the save is given up. */
export const COMPLETION_MAX_ATTEMPTS = 30
/** A save older than this is given up (the user has moved on). */
export const COMPLETION_MAX_AGE_MS = 7 * 24 * 60 * 60 * 1000

/** The profile's list progress already counts the episode (a rewatch): saving it would move the progress back. */
export function listHasEpisode(listProgress: number | null | undefined, episodeNumber: number): boolean {
    return (listProgress ?? 0) >= episodeNumber
}

export function completionSaveKey(save: CompletionSaveRequest): string {
    return `${save.serverUrl}|${save.profileId ?? "-"}|${save.mediaId}|${save.episodeNumber}`
}

/** The wait before the next timed retry, after `failures` failed requests in this run. */
export function completionRetryDelayMs(failures: number): number {
    const index = Math.min(Math.max(failures, 1), COMPLETION_RETRY_DELAYS_MS.length) - 1
    return COMPLETION_RETRY_DELAYS_MS[index]
}

/** The server refused the request itself (bad media, unsupported entry): sending it again won't help. */
export function isPermanentCompletionFailure(status: number | undefined): boolean {
    return status === 400 || status === 404 || status === 409 || status === 422
}

function errorOf(error: unknown): CompletionSaveError {
    if (typeof error === "object" && error !== null) {
        const { status, error: seaMessage, message } = error as { status?: unknown; error?: unknown; message?: unknown }
        const text = typeof seaMessage === "string" ? seaMessage : typeof message === "string" ? message : String(error)
        return { status: typeof status === "number" ? status : undefined, message: text }
    }
    return { message: String(error) }
}

function isEntry(value: unknown): value is PendingCompletionSave {
    if (typeof value !== "object" || value === null) return false
    const v = value as Record<string, unknown>
    return typeof v.serverUrl === "string"
        && (v.profileId === null || typeof v.profileId === "number")
        && typeof v.mediaId === "number" && v.mediaId > 0
        && typeof v.episodeNumber === "number" && v.episodeNumber > 0
        && typeof v.totalEpisodes === "number"
        && typeof v.createdAt === "number"
        && typeof v.attempts === "number"
        && (v.auto === undefined || typeof v.auto === "boolean")
}

export function parseCompletionQueue(json: string | null | undefined): PendingCompletionSave[] {
    if (!json) return []
    try {
        const parsed: unknown = JSON.parse(json)
        if (!Array.isArray(parsed)) return []
        // A save stored by an older version has no `auto` flag: it counts as automatic, so it is
        // checked against the list (and never sent blind) like one.
        return parsed.filter(isEntry).map(entry => ({ ...entry, auto: entry.auto ?? true, key: completionSaveKey(entry) }))
    }
    catch {
        return []
    }
}

export type CompletionSaveQueue = {
    /** Queues the save and sends it now if it can be sent. Returns its key. */
    save: (request: CompletionSaveRequest) => string
    /** Sends every queued save that can be sent now (leaving the player, app start, reconnect). */
    flush: (reason: string) => Promise<void>
    isPending: (key: string) => boolean
    /**
     * Drops a queued save (the user marked the episode unwatched). Resolves once
     * no request for it is in flight, so a later save of a lower progress
     * reaches the server after it; a request already sent isn't retried.
     */
    cancel: (key: string) => Promise<void>
    pending: () => PendingCompletionSave[]
    subscribe: (listener: (save: PendingCompletionSave, outcome: CompletionSaveOutcome) => void) => () => void
}

export function createCompletionSaveQueue(deps: CompletionSaveDeps): CompletionSaveQueue {
    const log = deps.log ?? (() => {})
    const entries = new Map<string, PendingCompletionSave>()
    /** Entries read from storage: checked with alreadyWatched before the first send of this run. */
    const restored = new Set<string>()
    const inFlight = new Map<string, Promise<void>>()
    const timers = new Map<string, unknown>()
    const failuresThisRun = new Map<string, number>()
    const listeners = new Set<(save: PendingCompletionSave, outcome: CompletionSaveOutcome) => void>()
    let loaded = false

    function persist() {
        const list = Array.from(entries.values()).map(({ key: _key, ...rest }) => rest)
        deps.persist(JSON.stringify(list))
    }

    function ensureLoaded() {
        if (loaded) return
        loaded = true
        const now = deps.now()
        let pruned = false
        for (const entry of parseCompletionQueue(deps.load())) {
            if (now - entry.createdAt > COMPLETION_MAX_AGE_MS || entry.attempts >= COMPLETION_MAX_ATTEMPTS) {
                log("warning", `Gave up the save of episode ${entry.episodeNumber} of ${entry.mediaId} (${entry.attempts} attempts)`)
                pruned = true
                continue
            }
            entries.set(entry.key, entry)
            restored.add(entry.key)
        }
        if (pruned) persist()
    }

    function clearTimerFor(key: string) {
        const handle = timers.get(key)
        if (handle !== undefined) {
            deps.clearTimer(handle)
            timers.delete(key)
        }
    }

    function finish(entry: PendingCompletionSave, outcome: CompletionSaveOutcome) {
        clearTimerFor(entry.key)
        entries.delete(entry.key)
        restored.delete(entry.key)
        failuresThisRun.delete(entry.key)
        persist()
        for (const listener of Array.from(listeners)) listener(entry, outcome)
    }

    function scheduleRetry(entry: PendingCompletionSave) {
        const failures = failuresThisRun.get(entry.key) ?? 0
        if (failures > COMPLETION_RETRIES_PER_RUN) return
        clearTimerFor(entry.key)
        const handle = deps.setTimer(() => {
            timers.delete(entry.key)
            void attempt(entry.key)
        }, completionRetryDelayMs(failures))
        timers.set(entry.key, handle)
    }

    /** Cancelled while its request was out: nothing more to do or report for it. */
    function cancelled(entry: PendingCompletionSave) {
        return entries.get(entry.key) !== entry
    }

    /**
     * The list check; its failure is never the save's own refusal: a 4xx from reading the list
     * entry retries the save instead of dropping it (only the progress update's answer can).
     */
    async function listCheck(check: (save: PendingCompletionSave) => Promise<boolean>, entry: PendingCompletionSave): Promise<boolean> {
        try {
            return await check(entry)
        }
        catch (error) {
            throw { message: `could not read the list: ${errorOf(error).message}` }
        }
    }

        async function run(entry: PendingCompletionSave) {
        entry.attempts += 1
        persist()
        try {
            if ((entry.auto || restored.has(entry.key)) && deps.alreadyWatched && await listCheck(deps.alreadyWatched, entry)) {
                if (cancelled(entry)) return
                log("info", `Episode ${entry.episodeNumber} of ${entry.mediaId} is already watched, dropped the queued save`)
                finish(entry, "already-watched")
                return
            }
            if (cancelled(entry)) return
            await deps.send(entry)
            if (cancelled(entry)) return
            log("info", `Saved episode ${entry.episodeNumber} of ${entry.mediaId} as watched (attempt ${entry.attempts})`)
            finish(entry, "saved")
        }
        catch (error) {
            if (cancelled(entry)) return
            const { status, message } = errorOf(error)
            if (isPermanentCompletionFailure(status) || entry.attempts >= COMPLETION_MAX_ATTEMPTS) {
                log("warning", `Gave up the save of episode ${entry.episodeNumber} of ${entry.mediaId}: ${message}`)
                finish(entry, "dropped")
                return
            }
            entry.lastError = message
            persist()
            failuresThisRun.set(entry.key, (failuresThisRun.get(entry.key) ?? 0) + 1)
            log("warning", `Saving episode ${entry.episodeNumber} of ${entry.mediaId} failed (attempt ${entry.attempts}): ${message}`)
            scheduleRetry(entry)
        }
    }

    function attempt(key: string): Promise<void> {
        const running = inFlight.get(key)
        // One request at a time per episode: a second success would be a duplicate.
        if (running) return running
        const entry = entries.get(key)
        if (!entry || !deps.canSend(entry)) return Promise.resolve()
        clearTimerFor(key)
        const promise = run(entry).finally(() => {
            inFlight.delete(key)
        })
        inFlight.set(key, promise)
        return promise
    }

    return {
        save(request) {
            ensureLoaded()
            const key = completionSaveKey(request)
            const existing = entries.get(key)
            if (existing) {
                // Already queued: newer details, still one entry.
                existing.malId = request.malId ?? existing.malId
                existing.totalEpisodes = request.totalEpisodes || existing.totalEpisodes
                // An explicit save of the episode isn't checked against the list any more.
                if (!request.auto) existing.auto = false
                persist()
            } else {
                entries.set(key, { ...request, key, createdAt: deps.now(), attempts: 0 })
                persist()
            }
            // A save waiting for its backoff keeps waiting; a new one goes now.
            if (!timers.has(key)) void attempt(key)
            return key
        },
        async flush(reason) {
            ensureLoaded()
            if (entries.size === 0) return
            log("info", `Sending ${entries.size} queued episode save(s) (${reason})`)
            await Promise.all(Array.from(entries.keys()).map(key => attempt(key)))
        },
        isPending(key) {
            ensureLoaded()
            return entries.has(key)
        },
        async cancel(key) {
            ensureLoaded()
            const running = inFlight.get(key)
            if (entries.delete(key)) {
                clearTimerFor(key)
                restored.delete(key)
                failuresThisRun.delete(key)
                persist()
                log("info", `Dropped the queued save ${key.split("|").slice(-2).join(" / ")} (marked unwatched)`)
            }
            if (running) await running
        },
        pending() {
            ensureLoaded()
            return Array.from(entries.values()).map(entry => ({ ...entry }))
        },
        subscribe(listener) {
            listeners.add(listener)
            return () => {
                listeners.delete(listener)
            }
        },
    }
}
