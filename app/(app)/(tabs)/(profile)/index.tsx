import { MobileProfileScreen } from "@/components/features/profile/mobile-profile-screen"
import { TVSettingsScreen } from "@/features/settings"
import { Platform } from "react-native"

/** The Profile tab: the TV's Settings screen (@/features/settings), or the phone's profile. */
export default function ProfileScreen() {
    if (Platform.isTV) {
        return <TVSettingsScreen />
    }

    return <MobileProfileScreen />
}
