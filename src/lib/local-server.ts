import { Status } from "@/api/generated/types"
import { getStoredJsonValue } from "@/atoms/storage"
import { useServerStatus, useServerUrl } from "@/atoms/server.atoms"
import { useMemo } from "react"

// Whether the server runs on this device (or on a phone): the player then plays its library
// files even without a live connection. Moved unchanged from src/lib/downloads (parked, T-11).

export function isLocalServer(serverUrlStr: string): boolean {
    if (!serverUrlStr) return false
    try {
        const url = new URL(serverUrlStr)
        const hostname = url.hostname.toLowerCase()
        if (
            hostname === "localhost" ||
            hostname === "127.0.0.1" ||
            hostname === "::1" ||
            hostname === "0.0.0.0"
        ) {
            return true
        }
    }
    catch {
        if (
            serverUrlStr.includes("localhost") ||
            serverUrlStr.includes("127.0.0.1") ||
            serverUrlStr.includes("::1") ||
            serverUrlStr.includes("0.0.0.0")
        ) {
            return true
        }
    }
    const status = getStoredJsonValue<Status>("sea-server-status")
    const serverOS = status?.os?.toLowerCase()
    if (serverOS === "android" || serverOS === "ios") {
        return true
    }
    return false
}

export function useIsLocalServer(): boolean {
    const serverUrl = useServerUrl()
    const serverStatus = useServerStatus()
    return useMemo(() => {
        if (!serverUrl) return false
        if (isLocalServer(serverUrl)) return true
        const os = serverStatus?.os?.toLowerCase()
        return os === "android" || os === "ios"
    }, [serverUrl, serverStatus])
}
