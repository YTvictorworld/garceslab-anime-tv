# Marking episodes as watched (#51)

Date: 2026-11
Files: `src/lib/player/mark-watched.ts`, `src/lib/player/use-continuity-sync.ts`, `src/components/features/player/hooks/use-mark-watched-prompt.ts`, `src/components/tv/tv-mark-watched-card.tsx`, `app/(app)/(media)/player.tsx`, `src/components/features/player/hooks/use-player-watched-eye.ts`, `src/components/tv/tv-player-controls.tsx`, `src/lib/player/completion-save-queue.ts`, `src/components/tv/tv-watched-eye.tsx`, `src/components/tv/tv-watched-eye-layout.ts`, `src/components/tv/tv-episode-card.tsx`, `src/lib/webos/spatial-navigation.ts`, `src/components/tv/tv-episode-actions.tsx`, `src/components/tv/tv-continue-card.tsx`, `app/(app)/_layout.tsx`, `tests/mark-watched.test.ts`, `tests/completion-save-queue.test.ts`

## 2026-11 (episode progress: marking episodes watched)

- **Watched at the credits** (`src/lib/player/mark-watched.ts`, `use-continuity-sync.ts`): the
  automatic save happens when playback reaches the ending credits (ED from chapters or AniSkip,
  trusted only in the last 30 % of the runtime) or 85 %, whichever comes first;
  leaving earlier never marks the episode.
- **"Mark as watched" choices** (`src/lib/player/mark-watched.ts`,
  `src/components/features/player/hooks/use-mark-watched-prompt.ts`,
  `src/components/tv/tv-mark-watched-card.tsx`, a few lines in `app/(app)/(media)/player.tsx`,
  `markCompleted` in `use-continuity-sync.ts`): "Next episode" before the credits and 85 % offers "Mark
  as watched and continue" / "Continue without marking" (focused by default).
- **Watched eye in the player** (`src/components/features/player/hooks/use-player-watched-eye.ts`,
  a button and `checked` / `tint` props on `TVRoundControl` in `tv-player-controls.tsx`,
  `setUserWatchedChoice` / `cancelCompletion` in `use-continuity-sync.ts`, `cancel` in
  `completion-save-queue.ts`, `saveEpisodeProgress` resolving with the result): marks or unmarks
  the playing episode; the automatic save respects that choice.
- **Watched eye** (`src/components/tv/tv-watched-eye.tsx`, `tv-watched-eye-layout.ts`, used by
  the anime page and the torrent and online stream episode lists; a `trailingInset` prop on
  `tv-episode-card.tsx`): an eye at the end of each episode's title line shows and toggles
  watched / unwatched. `src/lib/webos/spatial-navigation.ts` gets "satellites"
  (`registerFocusSatellite`, `satellitePlan`): the eye is reached with Down from its card, Up
  returns, Left / Right move between eyes, and nothing else lands on it. `rankCandidates` is
  exported for the test (and the module imports its helpers with `.ts` extensions so node can
  load it).
- **Continue watching actions** (`src/components/tv/tv-episode-actions.tsx`, an `actions` prop
  on `tv-episode-card.tsx` set by `tv-continue-card.tsx`, mounted in `app/(app)/_layout.tsx`):
  hold OK or the yellow key to mark the episode watched without playing it.
- Tests in `tests/mark-watched.test.ts` and `tests/completion-save-queue.test.ts`; docs in
  `docs/episode-progress.md`, `docs/remote-and-navigation.md`, `docs/direct-play.md` and
  `webos/README.md`.
