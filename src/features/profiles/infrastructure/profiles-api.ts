import { buildSeaQuery, useServerQuery } from "@/api/client/requests"
import { API_ENDPOINTS } from "@/api/generated/endpoints"
import type { Avatar, Profile, ProfileImportResult, ProfileSession } from "@/api/generated/types"
import { useGetStatus } from "@/api/hooks/status.hooks"
import type { ProfilesPorts } from "../application/ports"

/**
 * Garceslab Anime: local profiles ("Who's watching?", "Create your profile").
 * The selector and setup routes work without a profile, so these run before
 * one is selected. Errors are shown by the screens (muteError).
 *
 * The profiles feature's ports that talk to the server (profilesApi, at the
 * end). The server's generated types are assigned to the feature's own
 * (../domain/profile.ts) there, so a change on the server fails
 * `npm run typecheck` in this file, the one place to adapt.
 */

export function useGetProfiles(enabled = true) {
    return useServerQuery<Profile[]>({
        endpoint: API_ENDPOINTS.PROFILES.GetProfiles.endpoint,
        method: API_ENDPOINTS.PROFILES.GetProfiles.methods[0],
        queryKey: [API_ENDPOINTS.PROFILES.GetProfiles.key],
        enabled,
        muteError: true,
        // Never kept across launches: the picker always asks the server.
        gcTime: 0,
        refetchOnMount: "always",
    })
}

export function useGetAvatarCatalog(enabled = true) {
    return useServerQuery<Avatar[]>({
        endpoint: API_ENDPOINTS.PROFILES.GetAvatarCatalog.endpoint,
        method: API_ENDPOINTS.PROFILES.GetAvatarCatalog.methods[0],
        queryKey: [API_ENDPOINTS.PROFILES.GetAvatarCatalog.key],
        enabled,
        muteError: true,
        staleTime: Infinity,
    })
}

function withId(endpoint: string, id: number) {
    return endpoint.replace("{id}", String(id))
}

export function selectProfile(serverUrl: string | null, id: number, pin?: string) {
    return buildSeaQuery<ProfileSession, { pin: string }>({
        serverUrl,
        endpoint: withId(API_ENDPOINTS.PROFILES.SelectProfile.endpoint, id),
        method: "POST",
        data: pin ? { pin } : undefined,
        muteError: true,
    })
}

export function createProfile(serverUrl: string | null, input: { name: string; avatarId: string; pin?: string }) {
    return buildSeaQuery<Profile, typeof input>({
        serverUrl,
        endpoint: API_ENDPOINTS.PROFILES.CreateProfile.endpoint,
        method: "POST",
        data: input,
        muteError: true,
    })
}

export function logoutProfile(serverUrl: string | null, profileToken?: string) {
    return buildSeaQuery<boolean>({
        serverUrl,
        endpoint: API_ENDPOINTS.PROFILES.ProfileLogout.endpoint,
        method: "POST",
        muteError: true,
        profileToken,
    })
}

/*
 * Editing a profile needs a profile session (the server's user-data routes),
 * which "Who's watching?" doesn't have: the TV opens one for the profile being
 * edited (selectProfile, with its PIN) and sends its token with these.
 */

/** Renames the profile or changes its avatar. */
export function updateProfile(serverUrl: string | null, id: number, patch: { name?: string; avatarId?: string }, profileToken: string) {
    return buildSeaQuery<Profile, typeof patch>({
        serverUrl,
        endpoint: withId(API_ENDPOINTS.PROFILES.UpdateProfile.endpoint, id),
        method: "PATCH",
        data: patch,
        muteError: true,
        profileToken,
    })
}

/** Sets or changes the PIN, or removes it with null. The server then closes the profile's sessions. */
export function setProfilePin(serverUrl: string | null, id: number, pin: string | null, profileToken: string) {
    return buildSeaQuery<boolean, { pin: string | null }>({
        serverUrl,
        endpoint: withId(API_ENDPOINTS.PROFILES.SetProfilePin.endpoint, id),
        method: "PUT",
        data: { pin },
        muteError: true,
        profileToken,
    })
}

/** Moves the profile to the server's trash (restorable from the web for 30 days). */
export function deleteProfile(serverUrl: string | null, id: number, profileToken: string) {
    return buildSeaQuery<boolean>({
        serverUrl,
        endpoint: withId(API_ENDPOINTS.PROFILES.DeleteProfile.endpoint, id),
        method: "DELETE",
        muteError: true,
        profileToken,
    })
}

/** A public AniList list, by user name (no account or token). */
export function importAnilistList(serverUrl: string | null, id: number, username: string) {
    return buildSeaQuery<ProfileImportResult, { username: string; mode: string }>({
        serverUrl,
        endpoint: withId(API_ENDPOINTS.PROFILES_DATA.ImportProfileAnilist.endpoint, id),
        method: "POST",
        data: { username, mode: "merge" },
        muteError: true,
        // The server pages through the whole list.
        timeoutMs: 120_000,
    })
}

/** The list of the AniList account the server was using before profiles. */
export function importServerAccountList(serverUrl: string | null, id: number) {
    return buildSeaQuery<ProfileImportResult, { mode: string }>({
        serverUrl,
        endpoint: withId(API_ENDPOINTS.PROFILES_DATA.ImportProfileServerAccount.endpoint, id),
        method: "POST",
        data: { mode: "merge" },
        muteError: true,
        timeoutMs: 120_000,
    })
}

/**
 * The ports' server part, a fixed object so the screens always call the same
 * query hooks. The player's two members (ending the kept stream, syncing the
 * player preferences) are added by src/composition/providers/profiles-provider.tsx.
 */
export const profilesApi: Omit<ProfilesPorts, "endKeptStream" | "startPlayerPrefsSync"> = {
    useProfiles: useGetProfiles,
    useAvatarCatalog: useGetAvatarCatalog,
    useServerStatus: useGetStatus,
    selectProfile,
    createProfile,
    logoutProfile,
    updateProfile,
    setProfilePin,
    deleteProfile,
    importAnilistList,
    importServerAccountList,
}
