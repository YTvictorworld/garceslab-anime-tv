import { MobileDiscoverScreen } from "@/components/features/discover/mobile-discover-screen"
import { TVDiscoverScreen } from "@/features/discover"
import { Platform } from "react-native"

/** The Discover tab: the TV's own screen (@/features/discover), or the phone's. */
export default function DiscoverScreen() {
    if (Platform.isTV) {
        return <TVDiscoverScreen />
    }

    return <MobileDiscoverScreen />
}
