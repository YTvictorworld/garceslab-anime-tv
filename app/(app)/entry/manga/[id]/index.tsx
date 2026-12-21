import { NotAvailableScreen } from "@/components/shared/not-available-screen"

// Garceslab Anime: manga is parked (src/parked/manga). Phone lists and Discover still show manga
// titles from AniList; opening one lands here.
export default function Screen() {
    return <NotAvailableScreen feature="Manga" />
}
