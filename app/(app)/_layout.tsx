import { ServerDataWrapper } from "@/api/components/server-data-wrapper"
import { useServerUrl } from "@/atoms/server.atoms"
import { useDownloadQueueResumeService } from "@/lib/downloads/download-queue-resume-service"
import { useDownloadSnapshotRefreshService, useOfflineSyncService, useServerLocalSyncService } from "@/lib/offline"
import { TVEpisodeActionsHost } from "@/components/tv/tv-episode-actions"
import { TVEntryRouteTracker } from "@/components/tv/tv-focus"
import { TVUpdateHostMount } from "@/components/tv/tv-update-banner"
import { tvStackScreenLayout } from "@/components/tv/tv-screen-transition"
import { usePlayerEventListener } from "@/lib/player"
import { useCompletionSaveService } from "@/lib/player/completion-save"
import { useWebOSLaunchParams } from "@/lib/webos/use-launch-params"
import { Stack } from "expo-router"
import { Platform, View } from "react-native"

function BackgroundServices() {
    useOfflineSyncService()
    useDownloadSnapshotRefreshService()
    useServerLocalSyncService()
    useDownloadQueueResumeService()
    return null
}

function PlayerEventMount() {
    usePlayerEventListener()
    return null
}

/** Garceslab Anime: sends the episode "watched" saves that failed or were left (docs/features/episode-progress.md). */
function CompletionSaveMount() {
    useCompletionSaveService()
    return null
}

function WebOSLaunchMount() {
    useWebOSLaunchParams()
    return null
}

export default function AppLayout() {
    const serverUrl = useServerUrl()

    // ServerUrlWrapper in root _layout handles redirect to set-server-url
    // when serverUrl is null. We just show nothing here while waiting.
    if (!serverUrl) {
        return <View className="bg-background flex-1" />
    }

    return (
        <ServerDataWrapper>
            {!Platform.isTV && <BackgroundServices />}
            <PlayerEventMount />
            <CompletionSaveMount />
            {Platform.isTV && <TVEntryRouteTracker />}
            {Platform.OS === "web" && <WebOSLaunchMount />}
            <Stack screenOptions={{ headerShown: false }} screenLayout={Platform.isTV ? tvStackScreenLayout : undefined}>
                <Stack.Screen name="(tabs)" options={{ headerShown: false }} />
                <Stack.Screen
                    name="entry"
                    options={{
                        headerShown: false,
                        animation: "slide_from_right",
                    }}
                />
                <Stack.Screen name="(media)" options={{ headerShown: false }} />
                <Stack.Screen name="tv-update-changes" options={{ headerShown: false }} />
                <Stack.Screen name="tv-time-zone" options={{ headerShown: false }} />
            </Stack>
            {/* Garceslab Anime: TV update status and install confirmation (webOS only, docs/features/tv-updates.md) */}
            {Platform.isTV && <TVUpdateHostMount />}
            {/* Garceslab Anime: "Mark as watched" on episode cards (docs/features/episode-progress.md) */}
            {Platform.isTV && <TVEpisodeActionsHost />}
        </ServerDataWrapper>
    )
}
