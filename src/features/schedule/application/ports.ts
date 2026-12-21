import type { ScheduleCollectionList, ScheduleItem } from "../domain/schedule-days.ts"

/**
 * The schedule's request (the request object itself, so reading `data`,
 * `error` or `isLoading` subscribes the screen to it exactly as before).
 */
export type ScheduleRequest = {
    readonly data?: ScheduleItem[] | undefined
    readonly error: unknown
    readonly isLoading: boolean
}

/**
 * What the Schedule tab needs from outside the feature: the server's schedule
 * of the profile's anime and, for an older server without it, the profile's
 * collection. src/composition/providers/schedule-provider.tsx puts the app's
 * implementation in the feature's context (ports-context.ts).
 *
 * Its members are hooks around the server's own React Query hooks (the same
 * requests, keys and options as before the screen moved into the feature),
 * in a fixed object, so the screen calls the same hooks in the same order.
 */
export type SchedulePorts = {
    /** The profile's schedule (the server caches it per profile). Errors stay quiet: the screen falls back. */
    useSchedule(enabled: boolean): ScheduleRequest
    /** The lists of the profile's anime collection (the fallback, and each anime's progress). */
    useCollectionLists(): readonly ScheduleCollectionList[] | undefined
}
