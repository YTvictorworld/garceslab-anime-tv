import type { AppTabConfig } from "@/components/layout/tabs"

/**
 * The app's tabs, in the nav bar's order. My Lists has no tab button (the TV nav bar and the
 * phone open it from elsewhere).
 */
export const APP_TABS: AppTabConfig[] = [
    {
        show: true,
        name: "(library)",
        displayName: "Anime",
        icon: "tv",
    },
    {
        show: true,
        name: "schedule",
        displayName: "Schedule",
        icon: "calendar",
    },
    {
        show: true,
        name: "discover",
        displayName: "Discover",
        icon: "compass",
    },
    {
        show: true,
        name: "(profile)",
        displayName: "Profile",
        icon: "cog-outline",
    },
    {
        show: false,
        name: "my-lists",
        displayName: "My Lists",
        icon: "albums",
    },
]

/**
 * How the TV mounts its tabs. A tab mounts the first time it is opened (`lazy`, the
 * navigator's default, written out here) and then stays mounted: switching tabs only hides the
 * others (`detachInactiveScreens`: `display: none` on webOS), it never unmounts them. They are
 * not frozen yet: see docs/features/remote-and-navigation.md, "Tabs".
 */
export const TV_TAB_SCREEN_OPTIONS = {
    headerShown: false,
    animation: "none",
    lazy: true,
    tabBarStyle: { display: "none" },
} as const
