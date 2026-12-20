import type { UseQueryResult } from "@tanstack/react-query"
import type {
    Avatar,
    NewProfile,
    Profile,
    ProfileImportResult,
    ProfileRequestError,
    ProfileSession,
    ProfilesServerStatus,
} from "../domain/profile.ts"

/** A server query as the profile screens read it (React Query's result). */
export type ProfilesQuery<T> = UseQueryResult<T | undefined, ProfileRequestError>

/**
 * What the profile screens need from outside the feature.
 * src/composition/providers/profiles-provider.tsx puts the app's
 * implementation in the feature's context (ports-context.ts).
 *
 * The three `use…` members are the server queries the screens already used
 * (the profile list, the avatar catalogue and the server status), passed in
 * as hooks so their cache keys and options stay exactly the same; the
 * implementation is a fixed object, so a screen always calls the same hooks.
 * The requests take the server URL first, like before. A failed request
 * rejects with a ProfileRequestError.
 */
export type ProfilesPorts = {
    /** The profile list. Never kept across launches: the picker always asks the server. */
    useProfiles(enabled?: boolean): ProfilesQuery<Profile[]>
    /** The avatar catalogue the server offers. */
    useAvatarCatalog(enabled?: boolean): ProfilesQuery<Avatar[]>
    /** The server status (whether it has profiles, and whether the first one is still to create). */
    useServerStatus(options: { enabled: boolean }): ProfilesQuery<ProfilesServerStatus>
    selectProfile(serverUrl: string | null, id: number, pin?: string): Promise<ProfileSession | undefined>
    createProfile(serverUrl: string | null, input: NewProfile): Promise<Profile | undefined>
    logoutProfile(serverUrl: string | null, profileToken?: string): Promise<boolean | undefined>
    /** Renames the profile or changes its avatar (with a session of that profile). */
    updateProfile(serverUrl: string | null, id: number, patch: { name?: string; avatarId?: string }, profileToken: string): Promise<Profile | undefined>
    /** Sets or changes the PIN, or removes it with null. */
    setProfilePin(serverUrl: string | null, id: number, pin: string | null, profileToken: string): Promise<boolean | undefined>
    /** Moves the profile to the server's trash. */
    deleteProfile(serverUrl: string | null, id: number, profileToken: string): Promise<boolean | undefined>
    /** A public AniList list, by user name. */
    importAnilistList(serverUrl: string | null, id: number, username: string): Promise<ProfileImportResult | undefined>
    /** The list of the AniList account the server was using before profiles. */
    importServerAccountList(serverUrl: string | null, id: number): Promise<ProfileImportResult | undefined>
    /** The player: ends the stream it kept open (it belongs to the profile being left). */
    endKeptStream(): void
    /** The player: the entered profile's player preferences replace this TV's. */
    startPlayerPrefsSync(serverUrl: string | null, profileId: number): void
}
