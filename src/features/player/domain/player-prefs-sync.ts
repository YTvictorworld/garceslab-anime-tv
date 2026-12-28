/**
 * Garceslab Anime: the player preferences that follow the profile. The server
 * keeps them per profile (GET/PATCH /api/v1/profiles/me/player-prefs, section
 * "tv"); this module decides which local preferences are synced and keeps the
 * device and the server in step. Device-bound preferences (video output,
 * external player, gestures, API keys, per-file delays, stats) stay local.
 * A newer server (#393) keeps four of them once per profile for the TV and the
 * web (section "shared": subtitle and audio languages, skip filler, time zone):
 * they are read from there (falling back to "tv") and saved there; an older
 * server, without that section, keeps all of them in "tv" as before.
 * Free of React Native so it can be unit tested; player-prefs-remote.ts wires it.
 */
import { DEFAULT_SUBTITLE_LANGUAGES, isPreviousSubtitleDefault } from "./subtitle-defaults.ts"

/**
 * The profile's player preferences as the server keeps them (section "tv"):
 * the player's own copy of the server's type. player-prefs-remote.ts checks
 * that both have the same keys, so a change on the server fails
 * `npm run typecheck` there.
 */
export type TVPlayerPrefs = {
    preferredAudioLanguages?: string
    preferredSubtitleLanguages?: string
    ignoredSubtitleLabels?: string
    showSubtitles?: boolean
    subtitleFontSize?: number
    assRendering?: boolean
    autoPlay?: boolean
    autoNextEpisode?: boolean
    skipFillerEpisodes?: boolean
    autoSkipOpEd?: boolean
    skipDurationSec?: number
    buttonSeekSec?: number
    doubleTapSeekSec?: number
    speed?: number
    longPressFastForwardSpeed?: number
    timeZone?: string
}

/** The synced keys and the type each one must have. */
export const SYNCED_PLAYER_PREF_TYPES = {
    preferredAudioLanguages: "string",
    preferredSubtitleLanguages: "string",
    ignoredSubtitleLabels: "string",
    showSubtitles: "boolean",
    subtitleFontSize: "number",
    assRendering: "boolean",
    autoPlay: "boolean",
    autoNextEpisode: "boolean",
    skipFillerEpisodes: "boolean",
    autoSkipOpEd: "boolean",
    skipDurationSec: "number",
    buttonSeekSec: "number",
    doubleTapSeekSec: "number",
    speed: "number",
    longPressFastForwardSpeed: "number",
    timeZone: "string",
} as const satisfies Record<keyof TVPlayerPrefs, "string" | "number" | "boolean">

export type SyncedPlayerPrefKey = keyof typeof SYNCED_PLAYER_PREF_TYPES

/** The preferences a newer server keeps once per profile for the TV and the web (section "shared"). */
export const SHARED_PLAYER_PREF_KEYS = ["preferredSubtitleLanguages", "preferredAudioLanguages", "skipFillerEpisodes", "timeZone"] as const satisfies readonly SyncedPlayerPrefKey[]

export type SharedPlayerPrefs = Pick<TVPlayerPrefs, (typeof SHARED_PLAYER_PREF_KEYS)[number]>

/** What GET player-prefs answers, as far as the TV reads it: "shared" only on a newer server. */
export type ServerPlayerPrefs = { tv?: TVPlayerPrefs | null; shared?: SharedPlayerPrefs | null }

/** Whether the server keeps the shared section (it answers it, even empty). */
export function serverHasSharedPrefs(server: ServerPlayerPrefs | null | undefined): boolean {
    return !!server && Object.prototype.hasOwnProperty.call(server, "shared")
}

/** The profile's saved values: the shared ones (valid values) over the TV's own section. */
export function effectiveServerPrefs(server: ServerPlayerPrefs | null | undefined): TVPlayerPrefs | null {
    if (!server) return null
    const out: Record<string, unknown> = { ...server.tv ?? {} }
    const shared = server.shared as Record<string, unknown> | null | undefined
    for (const key of SHARED_PLAYER_PREF_KEYS) {
        if (shared && validValue(key, shared[key])) out[key] = shared[key]
    }
    return out as TVPlayerPrefs
}

/** A patch split into its shared part and the TV's own part. */
export function splitSharedPatch(patch: TVPlayerPrefs): { shared: SharedPlayerPrefs | null; tv: TVPlayerPrefs } {
    const shared: Record<string, unknown> = {}
    const tv: Record<string, unknown> = {}
    for (const [key, value] of Object.entries(patch)) {
        if (value === undefined) continue
        if ((SHARED_PLAYER_PREF_KEYS as readonly string[]).includes(key)) shared[key] = value
        else tv[key] = value
    }
    return { shared: Object.keys(shared).length > 0 ? shared as SharedPlayerPrefs : null, tv: tv as TVPlayerPrefs }
}

export const SYNCED_PLAYER_PREF_KEYS = Object.keys(SYNCED_PLAYER_PREF_TYPES) as SyncedPlayerPrefKey[]

/**
 * Garceslab Anime: keys that only newer servers know. The server refuses a
 * "tv" patch with a field it doesn't know, so these go in a request of their
 * own: with an older server only that request fails, the other preferences are
 * still saved and the value stays on this TV.
 */
export const SEPARATELY_SAVED_PLAYER_PREF_KEYS: readonly SyncedPlayerPrefKey[] = ["timeZone"]

/** The patch as the requests to send: the usual keys first, then each newer key alone. */
export function splitPlayerPrefsPatch(patch: TVPlayerPrefs): TVPlayerPrefs[] {
    const base: Record<string, unknown> = {}
    const separate: TVPlayerPrefs[] = []
    for (const [key, value] of Object.entries(patch)) {
        if (value === undefined) continue
        if (SEPARATELY_SAVED_PLAYER_PREF_KEYS.includes(key as SyncedPlayerPrefKey)) separate.push({ [key]: value } as TVPlayerPrefs)
        else base[key] = value
    }
    return Object.keys(base).length > 0 ? [base as TVPlayerPrefs, ...separate] : separate
}

function validValue(key: SyncedPlayerPrefKey, value: unknown): boolean {
    const type = SYNCED_PLAYER_PREF_TYPES[key]
    if (type === "number") return typeof value === "number" && Number.isFinite(value)
    return typeof value === type
}

/** The synced part of the local preferences (valid values only). */
export function pickSyncedPlayerPrefs(prefs: Record<string, unknown>): TVPlayerPrefs {
    const out: Record<string, unknown> = {}
    for (const key of SYNCED_PLAYER_PREF_KEYS) {
        if (validValue(key, prefs[key])) out[key] = prefs[key]
    }
    return out as TVPlayerPrefs
}

/** The local preferences with the profile's saved values on top. */
export function mergeServerPlayerPrefs<T extends Record<string, unknown>>(local: T, server: TVPlayerPrefs | null | undefined): T {
    if (!server) return local
    const next: Record<string, unknown> = { ...local }
    for (const key of SYNCED_PLAYER_PREF_KEYS) {
        const value = (server as Record<string, unknown>)[key]
        if (validValue(key, value)) next[key] = value
    }
    return next as T
}

/** The synced values that differ between two snapshots (what to save). */
export function changedSyncedPlayerPrefs(prev: TVPlayerPrefs, next: TVPlayerPrefs): TVPlayerPrefs | null {
    const out: Record<string, unknown> = {}
    let changed = false
    for (const key of SYNCED_PLAYER_PREF_KEYS) {
        const a = (prev as Record<string, unknown>)[key]
        const b = (next as Record<string, unknown>)[key]
        if (b !== undefined && a !== b) {
            out[key] = b
            changed = true
        }
    }
    return changed ? out as TVPlayerPrefs : null
}

function hasAny(prefs: TVPlayerPrefs | null | undefined) {
    return !!prefs && SYNCED_PLAYER_PREF_KEYS.some(key => (prefs as Record<string, unknown>)[key] !== undefined)
}

export type PlayerPrefsSyncDeps = {
    fetchPrefs: () => Promise<ServerPlayerPrefs | null | undefined>
    savePrefs: (tv: TVPlayerPrefs) => Promise<unknown>
    /** PATCH {"shared": ...}: only used when the server answered the shared section. */
    saveShared?: (shared: SharedPlayerPrefs) => Promise<unknown>
    getLocal: () => Record<string, unknown>
    setLocal: (next: Record<string, unknown>) => void
    /** setTimeout-like; returns a cancel function. */
    schedule?: (fn: () => void, ms: number) => () => void
    saveDelayMs?: number
    /**
     * Garceslab Anime: the one-time move of this profile from the previous
     * subtitle default to the new one. `isChecked` is true once this TV has
     * loaded the profile's saved values after the change.
     */
    subtitleDefault?: { isChecked: () => boolean; markChecked: () => void }
}

/**
 * One profile's sync: `load()` when the profile is entered (the server's values
 * replace the device's; a profile without saved values takes the device's as
 * its first copy), `localChanged()` after the device's preferences change
 * (saved after a short pause), `stop()` when the profile is left.
 */
export function createPlayerPrefsSync(deps: PlayerPrefsSyncDeps) {
    const schedule = deps.schedule ?? ((fn, ms) => {
        const t = setTimeout(fn, ms)
        return () => clearTimeout(t)
    })
    const delay = deps.saveDelayMs ?? 1500
    let synced: TVPlayerPrefs | null = null
    let stopped = false
    let sharedSupported = false
    let cancelPending: (() => void) | null = null

    /** Sends the patch (split, see splitPlayerPrefsPatch); settles with its first request. */
    function save(patch: TVPlayerPrefs): Promise<unknown> {
        // A newer server: the four shared preferences go in "shared" (for the TV and the web).
        const { shared, tv } = sharedSupported && deps.saveShared ? splitSharedPatch(patch) : { shared: null, tv: patch }
        const sharedSent = shared && deps.saveShared ? deps.saveShared(shared) : null
        const [first, ...rest] = splitPlayerPrefsPatch(tv)
        if (!first) return sharedSent ?? Promise.resolve()
        const sent = deps.savePrefs(first)
        for (const part of rest) void deps.savePrefs(part).catch(() => undefined)
        if (sharedSent) {
            void sent.catch(() => undefined)
            return sharedSent
        }
        return sent
    }

    async function load() {
        let server: ServerPlayerPrefs | null | undefined
        try {
            server = await deps.fetchPrefs()
        }
        catch {
            // Old server or offline: keep the device's preferences and don't save.
            return false
        }
        if (stopped) return false
        sharedSupported = serverHasSharedPrefs(server) && !!deps.saveShared
        const saved = effectiveServerPrefs(server)
        const local = deps.getLocal()
        const migration = deps.subtitleDefault
        const markChecked = () => migration?.markChecked()
        if (hasAny(saved)) {
            const merged: Record<string, unknown> = mergeServerPlayerPrefs(local, saved)
            // Saved before Spanish became the default and never changed: move it, once.
            const migrate = !!migration && !migration.isChecked() && isPreviousSubtitleDefault(saved!.preferredSubtitleLanguages)
            if (migrate) merged.preferredSubtitleLanguages = DEFAULT_SUBTITLE_LANGUAGES
            synced = pickSyncedPlayerPrefs(merged)
            deps.setLocal(merged)
            if (migrate) {
                // Checked only once the server has it, so a failed save is tried again next time.
                void save({ preferredSubtitleLanguages: DEFAULT_SUBTITLE_LANGUAGES }).then(markChecked, () => undefined)
            } else {
                markChecked()
            }
        } else {
            synced = pickSyncedPlayerPrefs(local)
            void save(synced).then(markChecked, () => undefined)
        }
        return true
    }

    function localChanged() {
        if (stopped || !synced) return
        cancelPending?.()
        cancelPending = schedule(() => {
            cancelPending = null
            if (stopped || !synced) return
            const next = pickSyncedPlayerPrefs(deps.getLocal())
            const patch = changedSyncedPlayerPrefs(synced, next)
            if (!patch) return
            synced = next
            void save(patch).catch(() => undefined)
        }, delay)
    }

    function stop() {
        stopped = true
        cancelPending?.()
        cancelPending = null
    }

    return { load, localChanged, stop, isLoaded: () => !!synced && !stopped }
}
