import type { ActiveStreamSession } from "@/lib/player"
import { getPlatformExternalPlayers } from "@/lib/player/external-players"

export function playerLabel(template: string | null): string {
    if (!template) return "Built-in player"
    const match = getPlatformExternalPlayers().find(player => player.urlTemplate === template)
    return match?.name ?? "Custom"
}

export function streamLabel(stream: ActiveStreamSession) {
    const mode = stream.streamMode === "debrid" ? "Debrid streaming" : "Torrent streaming"
    return stream.subtitle ? `${mode} (${stream.subtitle})` : mode
}
