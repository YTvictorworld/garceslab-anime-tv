import { MobileLibraryScreen } from "@/components/features/anime/mobile-library-screen"
import { TVLibraryScreen } from "@/features/home"
import { Platform } from "react-native"

/** The Anime tab: the TV's home screen (@/features/home), or the phone's library. */
export default function LibraryScreen() {
    if (Platform.isTV) {
        return <TVLibraryScreen />
    }

    return <MobileLibraryScreen />
}
