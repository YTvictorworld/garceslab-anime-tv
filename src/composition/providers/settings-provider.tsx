import type { SettingsPorts } from "@/features/settings/application/ports"
import { SettingsPortsContext } from "@/features/settings/application/ports-context"
import { settingsApi } from "@/features/settings/infrastructure/settings-api"
import * as React from "react"

/**
 * Garceslab Anime: plugs the TV's Settings screen into the live connection's
 * state and the server's status request. A fixed object, made once.
 */
const SETTINGS_PORTS: SettingsPorts = settingsApi

export function SettingsProvider({ children }: { children: React.ReactNode }) {
    return <SettingsPortsContext.Provider value={SETTINGS_PORTS}>{children}</SettingsPortsContext.Provider>
}
