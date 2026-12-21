import type { SchedulePorts } from "@/features/schedule/application/ports"
import { SchedulePortsContext } from "@/features/schedule/application/ports-context"
import { scheduleApi } from "@/features/schedule/infrastructure/schedule-api"
import * as React from "react"

/**
 * Garceslab Anime: plugs the Schedule tab into the server it is connected to
 * (the profile's schedule, and its collection for an older server). A fixed
 * object, made once.
 */
const SCHEDULE_PORTS: SchedulePorts = scheduleApi

export function ScheduleProvider({ children }: { children: React.ReactNode }) {
    return <SchedulePortsContext.Provider value={SCHEDULE_PORTS}>{children}</SchedulePortsContext.Provider>
}
