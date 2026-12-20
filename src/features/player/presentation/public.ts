// The player's components and screen hooks that code outside the feature places (re-exported
// by ../index.ts). The player route (app/(app)/(media)/player.tsx) still builds the screen
// from them until it moves into this folder too.
export { NEXT_EPISODE_CONFIRM_PROGRESS_THRESHOLD, NEXT_EPISODE_CONFIRM_REMAINING_SECONDS, TV_CONTROLS_HIDE_DELAY } from "./constants"
export { ExternalPlayerPickerSheet } from "./external-player-picker-sheet"
export {
    clamp,
    formatTime,
    getBackPanel,
    getChapterAtTime,
    getFillZoomScale,
    getSourceVideoAspectRatio,
} from "./helpers"
export { useAutoNextEpisode } from "./hooks/use-auto-next-episode"
export { useControlsVisibility } from "./hooks/use-controls-visibility"
export { useDoubleTapSeek } from "./hooks/use-double-tap-seek"
export { useLandscapeOrientationLock } from "./hooks/use-landscape-orientation-lock"
export { useMarkWatchedPrompt } from "./hooks/use-mark-watched-prompt"
export { usePlayerGestures } from "./hooks/use-player-gestures"
export { usePlayerWatchedEye } from "./hooks/use-player-watched-eye"
export { useSideAdjust } from "./hooks/use-side-adjust"
export { useSkipData } from "./hooks/use-skip-data"
export { useSwipeSeek } from "./hooks/use-swipe-seek"
export { useTVLongSeek } from "./hooks/use-tv-long-seek"
export { AutoNextCard, NextEpisodeConfirmCard } from "./player-auto-next"
export { ControlsOverlay, LockModeOverlay } from "./player-controls"
export {
    CenterTapFeedback,
    DoubleTapFlash,
    FastForwardBadge,
    PlayerStatsOverlay,
    SideAdjustHUD,
    SwipeSeekOverlay,
} from "./player-overlays"
export { PlayerPanelOverlay } from "./player-panel"
export { getBufferedRatio } from "./progress"
export { TVMarkWatchedCard } from "./tv-mark-watched-card"
export { TVPlayerControls } from "./tv-player-controls"
export { TVPlayerDialog } from "./tv-player-dialog"
export { playPlayerExit } from "./tv-player-exit"
export { TVPlayerPanel } from "./tv-player-panel"
export { TVUpNextAiringNote, TVUpNextCard } from "./tv-up-next-card"
export { createGestureRefs, type PlayerPanel, syncGestureRef } from "./types"
export { useTVScrub } from "./use-tv-scrub"
