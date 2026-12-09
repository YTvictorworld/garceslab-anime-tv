import { useEpisodeTag } from "../application/use-episode-tags"
import { TVEpisodeTagPill } from "./tv-episode-tag-pill"
import * as React from "react"
import { type StyleProp, type ViewStyle } from "react-native"

/**
 * Garceslab Anime: the pill for one episode, fetching the anime's tags itself
 * (shared cache, see useEpisodeTag). Renders nothing while there is no tag to
 * show, so a slide only asks for the anime it is showing. Used by the home
 * hero.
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
