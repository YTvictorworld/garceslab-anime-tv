import * as React from "react"
import type { ProfilesPorts } from "./ports.ts"

/**
 * The profiles feature's own context: which implementation of its ports the
 * screens and hooks use. src/composition/providers/profiles-provider.tsx fills
 * it for the app.
 */
export const ProfilesPortsContext = React.createContext<ProfilesPorts | null>(null)

export function useProfilesPorts(): ProfilesPorts {
    const ports = React.useContext(ProfilesPortsContext)
    if (!ports) throw new Error("Profiles: no ProfilesProvider above this component (src/composition/providers)")
    return ports
}
