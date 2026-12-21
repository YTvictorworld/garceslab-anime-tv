import { usePlayerPorts } from "./ports-context.ts"

/**
 * Mounted once in the signed-in layout: sends the "watched" saves left from
 * an earlier run on start, on reconnection and when a profile is selected
 * (../infrastructure/completion-save.ts, reached through the port).
 */
export function useCompletionSaveService() {
    usePlayerPorts().useCompletionSaveService()
}
