import { LuffyError } from "@/components/shared/luffy-error"
import { router } from "expo-router"
import * as React from "react"
import { Pressable, Text, View } from "react-native"

/**
 * Garceslab Anime: what a route of a parked feature shows (refactor step T-11, src/parked/).
 * The feature's old code is gone; links that still lead here say so instead of a blank page.
 */
export function NotAvailableScreen({ feature }: { feature: string }) {
    return (
        <View className="flex-1 bg-background justify-center">
            <LuffyError title="Not available" description={`${feature} isn't available in Garceslab Anime.`}>
                <Pressable
                    onPress={() => router.canGoBack() ? router.back() : router.replace("/(app)/(tabs)/(library)")}
                    className="mt-2 rounded-xl bg-white/10 px-5 py-2 active:opacity-75"
                    accessibilityRole="button"
                >
                    <Text className="text-sm font-semibold text-white">Go back</Text>
                </Pressable>
            </LuffyError>
        </View>
    )
}
