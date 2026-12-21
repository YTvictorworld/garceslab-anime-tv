import { MobileMyListsScreen } from "@/components/features/my-lists/mobile-my-lists-screen"
import { TVMyListsScreen } from "@/features/my-lists"
import { Platform } from "react-native"

/** My Lists: the TV's own screen (@/features/my-lists), or the phone's. */
export default function MyListsScreen() {
    if (Platform.isTV) {
        return <TVMyListsScreen />
    }

    return <MobileMyListsScreen />
}
