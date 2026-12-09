import { useEpisodeTag } from "@/api/hooks/episode-tags.hooks"
import { TVEpisodeTagPill } from "@/features/episode-tags"
import * as React from "react"
import { type StyleProp, type ViewStyle } from "react-native"

/**
 * Garceslab Anime: the pill for one episode, fetching the anime's tags itself
 * (shared cache, see useEpisodeTag). Renders nothing while there is no tag to
 * show, so a slide only asks for the anime it is showing. Used by the home
 * hero; it stays out of src/features/episode-tags/presentation because it
 * calls the API hook, which presentation/ may not import.
 */
export function TVEpisodeTagFor({ mediaId, episodeNumber, size, style }: {
    mediaId: number
    episodeNumber: number
    size?: number
    style?: StyleProp<ViewStyle>
}) {
    const kind = useEpisodeTag(mediaId, episodeNumber)
    return kind ? <TVEpisodeTagPill kind={kind} size={size} style={style} /> : null
}
