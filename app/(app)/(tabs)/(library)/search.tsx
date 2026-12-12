import { TVSearchScreen } from "@/features/search"
import { Redirect } from "expo-router"
import { Platform } from "react-native"

/**
 * The Anime tab's search button opens the TV's one search screen, the same as
 * Discover's: the whole AniList catalogue, with your own titles labelled (the
 * phone searches the library from its own header).
 */
export default function LibrarySearchScreen() {
    if (!Platform.isTV) return <Redirect href="/(app)/(tabs)/(library)" />
    return <TVSearchScreen />
}
