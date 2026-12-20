import { useCurrentUser } from "@/atoms/server.atoms"
import { TabBar } from "@/components/layout/tabs"
import { TVNavBar } from "@/components/tv/tv-nav-bar"
import { useTVUpdateBanner } from "@/features/tv-updates"
import { useTVTabTransition } from "@/components/tv/tv-screen-transition"
import { useSegments } from "expo-router"
import { Tabs } from "expo-router/js-tabs"
import * as React from "react"
import { Platform, View } from "react-native"
import { APP_TABS, TV_TAB_SCREEN_OPTIONS } from "./tab-config"
import { TabMountProbe } from "./tab-mount-probe"

/** The TV logs each tab's mounts (TabMountProbe); the screen itself is unchanged. */
const tvTabScreenLayout = ({ route, children }: { route: { name: string }; children: React.ReactElement }) => (
    <TabMountProbe tab={route.name}>{children}</TabMountProbe>
)

/** The tabs: on the TV with the nav bar on top and no tab bar, on the phone with its tab bar. */
export function TabLayout() {

    const user = useCurrentUser()
    // The tab on screen (e.g. "discover"), while one is: pages opened on top leave (tabs).
    const segments = useSegments() as string[]
    const tvTabsRef = useTVTabTransition(segments[1] === "(tabs)" ? segments[2] : undefined)
    // Garceslab Anime: the TV update banner, top right under the navigation bar (webOS).
    const updateBanner = useTVUpdateBanner()

    const tabs = APP_TABS

    if (Platform.isTV) {
        return (
            <View className="flex-1 bg-background">
                <View ref={tvTabsRef} style={{ flex: 1 }}>
                    <Tabs
                        detachInactiveScreens
                        screenOptions={TV_TAB_SCREEN_OPTIONS}
                        screenLayout={tvTabScreenLayout}
                    >
                        {tabs.map(tab => (
                            <Tabs.Screen
                                key={tab.name}
                                name={tab.name}
                                options={{
                                    ...tab.options,
                                    headerTitle: tab.displayName,
                                }}
                            />
                        ))}
                    </Tabs>
                </View>
                {updateBanner}
                <TVNavBar />
            </View>
        )
    }

    return (
        <Tabs
            screenOptions={{ headerShown: false }}
            tabBar={props => <TabBar user={user} tabs={tabs} {...props} />}
        >
            {tabs.map(tab => (
                <Tabs.Screen
                    key={tab.name}
                    name={tab.name}
                    options={{
                        ...tab.options,
                        headerTitle: tab.displayName,
                    }}
                />
            ))}
        </Tabs>
    )
}
