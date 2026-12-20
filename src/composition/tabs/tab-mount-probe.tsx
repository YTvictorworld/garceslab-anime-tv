import { logger } from "@/lib/utils/logger"
import * as React from "react"
import { createTabMountCounter } from "./tab-mounts"

const log = logger("tabs")
const counter = createTabMountCounter()

/**
 * Writes each mount and unmount of a TV tab to the debug log (`npm run debug:logs`), so a TV
 * test can tell whether switching tabs rebuilds them (#63). Renders its children as they are.
 */
export function TabMountProbe({ tab, children }: { tab: string; children: React.ReactNode }) {
    React.useEffect(() => {
        log.info(`Tab "${tab}" mounted (mount ${counter.mounted(tab)})`)
        return () => log.info(`Tab "${tab}" unmounted`)
    }, [tab])
    return children
}
