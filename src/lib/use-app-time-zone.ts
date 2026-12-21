import { getPlayerPreferences, setPlayerPreferences, subscribePlayerPreferences } from "../features/player/contracts/hooks"
import { appTimeZone, resolveTimeZone, type ResolvedTimeZone } from "@/lib/time-zone"
import * as React from "react"

/**
 * Garceslab Anime: the profile's Time zone setting (docs/features/home-and-schedule.md#time-zone).
 * It is stored with the player preferences, so it follows the profile like
 * them (player-prefs-sync.ts). The rules are in time-zone.ts.
 */

// Read once per change, not on every render of every card.
let cachedSetting: string | null = null

function readSetting(): string {
    if (cachedSetting === null) {
        const value = getPlayerPreferences().timeZone
        cachedSetting = typeof value === "string" ? value : ""
    }
    return cachedSetting
}

function subscribe(onChange: () => void) {
    return subscribePlayerPreferences(() => {
        cachedSetting = null
        onChange()
    })
}

subscribePlayerPreferences(() => {
    cachedSetting = null
})

/** The saved setting: an IANA name, or "" for Automatic. */
export function useTimeZoneSetting(): string {
    return React.useSyncExternalStore(subscribe, readSetting, readSetting)
}

export function setTimeZoneSetting(zone: string) {
    setPlayerPreferences({ timeZone: zone })
}

/** The zone every time and "which day" on the TV uses (undefined = the TV's own). */
export function useAppTimeZone(): string | undefined {
    return appTimeZone(useTimeZoneSetting())
}

/** The setting resolved, with where the zone comes from (for Settings). */
export function useResolvedTimeZone(): ResolvedTimeZone {
    const setting = useTimeZoneSetting()
    return React.useMemo(() => resolveTimeZone({ setting }), [setting])
}
