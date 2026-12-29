import { buildSeaQuery } from "@/api/client/requests"
import { API_ENDPOINTS } from "@/api/generated/endpoints"
import type { PlayerPrefs, TVPlayerPrefs } from "@/api/generated/types"
import {
    getPlayerPreferences,
    isProfileSubtitleDefaultChecked,
    markProfileSubtitleDefaultChecked,
    type PlayerPreferences,
    setPlayerPreferences,
    subscribePlayerPreferences,
} from "@/features/player"
import { createPlayerPrefsSync, type ServerPlayerPrefs, type SharedPlayerPrefs, type TVPlayerPrefs as PlayerTVPrefs } from "@/features/player"
import { getProfileSession, subscribeProfileSession } from "@/lib/profile/profile-session"

// The player's copy of the server's "tv" preferences (domain/player-prefs-sync.ts) has exactly
// the server's keys and value types: if the server changes them, typecheck fails here.
type SameKeys<A, B> = [keyof A] extends [keyof B] ? ([keyof B] extends [keyof A] ? true : false) : false
const playerPrefsMatchServer: SameKeys<TVPlayerPrefs, PlayerTVPrefs> = true
void playerPrefsMatchServer
const serverToPlayerPrefs = (prefs: TVPlayerPrefs): PlayerTVPrefs => prefs
const playerToServerPrefs = (prefs: PlayerTVPrefs): TVPlayerPrefs => prefs
void serverToPlayerPrefs
void playerToServerPrefs

/**
 * Garceslab Anime: the player preferences follow the profile. Started when a
 * profile is entered (useProfileSwitch), stopped when its session ends.
 */
const ENDPOINTS = API_ENDPOINTS.PROFILES_PLAYER

let active: { profileId: number, sync: ReturnType<typeof createPlayerPrefsSync> } | null = null
let unsubscribePrefs: (() => void) | null = null
let unsubscribeSession: (() => void) | null = null

function stopActive() {
    active?.sync.stop()
    active = null
}

export function startProfilePlayerPrefsSync(serverUrl: string | null, profileId: number) {
    stopActive()
    // Profile ids are per server.
    const migrationKey = `${serverUrl ?? ""}#${profileId}`
    const sync = createPlayerPrefsSync({
        // A newer server also answers "shared" (#393), which the generated type doesn't have yet.
        fetchPrefs: () => buildSeaQuery<PlayerPrefs & ServerPlayerPrefs>({
            serverUrl,
            endpoint: ENDPOINTS.GetMyPlayerPrefs.endpoint,
            method: "GET",
            muteError: true,
        }),
        savePrefs: (tv: TVPlayerPrefs) => buildSeaQuery<PlayerPrefs, { tv: TVPlayerPrefs }>({
            serverUrl,
            endpoint: ENDPOINTS.PatchMyPlayerPrefs.endpoint,
            method: "PATCH",
            data: { tv },
            muteError: true,
        }),
        saveShared: (shared: SharedPlayerPrefs) => buildSeaQuery<unknown, { shared: SharedPlayerPrefs }>({
            serverUrl,
            endpoint: ENDPOINTS.PatchMyPlayerPrefs.endpoint,
            method: "PATCH",
            data: { shared },
            muteError: true,
        }),
        getLocal: () => getPlayerPreferences() as unknown as Record<string, unknown>,
        setLocal: next => setPlayerPreferences(next as unknown as Partial<PlayerPreferences>),
        subtitleDefault: {
            isChecked: () => isProfileSubtitleDefaultChecked(migrationKey),
            markChecked: () => markProfileSubtitleDefaultChecked(migrationKey),
        },
    })
    active = { profileId, sync }
    unsubscribePrefs ??= subscribePlayerPreferences(() => active?.sync.localChanged())
    unsubscribeSession ??= subscribeProfileSession(() => {
        // Left the profile (switch, expiry, refused token): stop saving to it.
        if (active && getProfileSession()?.profile.id !== active.profileId) stopActive()
    })
    void sync.load()
}
