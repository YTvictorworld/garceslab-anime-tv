/**
 * Garceslab Anime: the profiles feature's own types (local profiles, "Who's
 * watching?"). The same fields as the server's generated types; the
 * translators in ../infrastructure/profiles-api.ts take the generated types
 * and return these, so a change on the server fails `npm run typecheck`
 * there. Pure TypeScript, so node --test can load it.
 */

export type Profile = {
    id: number
    name: string
    avatarId: string
    color?: string
    sortOrder: number
    scoreFormat: string
    titleLanguage: string
    deletedAt?: number
    createdAt: number
    updatedAt: number
    lastUsedAt?: number
    hasPin: boolean
    avatarUrl: string
}

/** What selecting a profile answers: the session token, when it ends (Unix seconds) and the profile. */
export type ProfileSession = {
    profileToken: string
    expiresAt: number
    profile?: Profile
}

/** One entry of the server's avatar catalogue. */
export type Avatar = {
    id: string
    file: string
    category: string
    label: string
    license: string
    licenseUrl: string
    creator: string
    source: string
    origin: string
    attribution?: string
    url: string
}

/** What importing a list into a profile answers. */
export type ProfileImportResult = {
    imported: number
    updated: number
    skipped: number
    errors?: Array<string>
    favourites?: number
}

/** The new profile's fields ("Create your profile"). */
export type NewProfile = { name: string; avatarId: string; pin?: string }

/** How a failed request rejects (the API client's error shape). */
export type ProfileRequestError = Error & {
    error: string
    status?: number
    /** Seconds, from a Retry-After header (a locked profile PIN). */
    retryAfter?: number
    errorCode?: string
    retryable?: boolean
    details?: Record<string, unknown>
}

/** The part of the server status the profile screens read. */
export type ProfilesServerStatus = {
    profiles?: { enabled?: boolean; needsSetup?: boolean } | null
}

/** An avatar's image URL on the server (`/profile-avatars/<file>`, public). */
export function avatarImageUrl(serverUrl: string | null | undefined, path: string | null | undefined): string | null {
    if (!serverUrl || !path) return null
    if (/^https?:\/\//.test(path)) return path
    return serverUrl.replace(/\/+$/, "") + (path.startsWith("/") ? path : `/${path}`)
}
