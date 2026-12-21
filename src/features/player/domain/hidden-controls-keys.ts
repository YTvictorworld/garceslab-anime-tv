/**
 * What a remote key does in the TV player while its controls are hidden (no
 * panel, prompt or Up next card open). Kept apart from the screen so tests
 * can check every key, with and without the floating Skip intro / outro
 * button (#81). Pure.
 *
 * - Left / right seek: on webOS on the press itself (a scrub step), elsewhere
 *   on the release.
 * - OK: with the floating skip button showing, it skips, and never also
 *   plays or pauses. Otherwise, on webOS it plays and pauses (it is the Magic
 *   Remote's wheel); elsewhere it shows the controls. Right after a skip it
 *   does neither: the focused button may have taken the press first and
 *   gone away (a render in between) before the key reached the screen.
 * - Up / down show the controls.
 * - Everything acts on the release, except webOS's left / right.
 */

export type HiddenControlsKeyAction =
    | "seek-back"
    | "seek-forward"
    | "skip"
    | "toggle-play"
    | "show-controls"
    | "none"

export function hiddenControlsKeyAction(options: {
    eventType: string
    /** 0 for the press, 1 for the release. */
    keyAction: 0 | 1 | undefined
    /** webOS / Tizen (Platform.OS === "web"). */
    web: boolean
    /** The floating Skip intro / outro button shows (and has the focus). */
    skipButtonShown: boolean
    /** A skip happened a moment ago (the same OK press). */
    justSkipped?: boolean
}): HiddenControlsKeyAction {
    const { eventType, keyAction, web, skipButtonShown, justSkipped = false } = options
    const seek = eventType === "left" ? "seek-back" : eventType === "right" ? "seek-forward" : null

    if (web && seek) return keyAction === 0 ? seek : "none"
    if (keyAction !== 1) return "none"
    if (seek) return seek

    if (eventType === "select" || eventType === "enter") {
        if (skipButtonShown) return "skip"
        if (justSkipped) return "none"
        return web ? "toggle-play" : "show-controls"
    }
    if (eventType === "up" || eventType === "down") return "show-controls"
    return "none"
}
