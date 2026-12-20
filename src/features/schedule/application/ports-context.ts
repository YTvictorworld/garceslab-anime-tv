import * as React from "react"
import type { SchedulePorts } from "./ports.ts"

/**
 * The schedule's own context: which implementation of its ports the screen
 * uses. src/composition/providers/schedule-provider.tsx fills it for the app.
 */
export const SchedulePortsContext = React.createContext<SchedulePorts | null>(null)

export function useSchedulePorts(): SchedulePorts {
    const ports = React.useContext(SchedulePortsContext)
    if (!ports) throw new Error("Schedule: no ScheduleProvider above this component (src/composition/providers)")
    return ports
}
