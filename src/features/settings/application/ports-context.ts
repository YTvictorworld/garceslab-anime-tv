import * as React from "react"
import type { SettingsPorts } from "./ports.ts"

/**
 * The Settings screen's own context: which implementation of its ports the
 * screen uses. src/composition/providers/settings-provider.tsx fills it for the app.
 */
export const SettingsPortsContext = React.createContext<SettingsPorts | null>(null)

export function useSettingsPorts(): SettingsPorts {
    const ports = React.useContext(SettingsPortsContext)
    if (!ports) throw new Error("Settings: no SettingsProvider above this component (src/composition/providers)")
    return ports
}
