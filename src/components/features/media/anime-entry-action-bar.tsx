import { Anime_Entry, Anime_Episode } from "@/api/generated/types"
import { ServerDownloadModal } from "@/components/features/media/server-download-modal"
import { Button } from "@/components/ui/button"
import { useIsLocalServer } from "@/lib/local-server"
import { useIsServerConnected } from "@/lib/offline"
import Ionicons from "@expo/vector-icons/Ionicons"
import React, { useState } from "react"
import { Text, View } from "react-native"

type AnimeEntryActionBarProps = {
    entry: Anime_Entry
    nextEpisode?: Anime_Episode
    onContinueWatching?: () => void
}

export function AnimeEntryActionBar({
    entry,
    nextEpisode,
    onContinueWatching,
}: AnimeEntryActionBarProps) {
    const [serverDownloadModalOpen, setServerDownloadModalOpen] = useState(false)
    const isConnected = useIsServerConnected()
    const isLocalServer = useIsLocalServer()


    return (
        <>
            <View className="flex-row items-center gap-2.5 px-4 pb-4 pt-1">
                {nextEpisode && onContinueWatching && (
                    <Button
                        className="flex-1 rounded-xl h-11"
                        onPress={onContinueWatching}
                    >
                        <View className="flex-row items-center gap-2">
                            <Ionicons name="play" size={15} color="black" />
                            <Text className="text-sm font-semibold text-primary-foreground" numberOfLines={1}>
                                {nextEpisode.displayTitle}
                            </Text>
                        </View>
                    </Button>
                )}

                {(isConnected && isLocalServer) && (
                    <Button
                        variant="secondary"
                        className="rounded-xl h-11 px-3.5"
                        style={!nextEpisode ? { flex: 1 } : undefined}
                        onPress={() => setServerDownloadModalOpen(true)}
                    >
                        <View className="flex-row items-center gap-2">
                            <Ionicons name="cloud-download-outline" size={17} color="white" />
                            <Text className="text-sm font-medium text-secondary-foreground">
                                {(nextEpisode && onContinueWatching) ? "Server" : "Download on Server"}
                            </Text>
                        </View>
                    </Button>
                )}
            </View>

            <ServerDownloadModal
                entry={entry}
                open={serverDownloadModalOpen}
                onOpenChange={setServerDownloadModalOpen}
            />
        </>
    )
}
