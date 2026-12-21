# A Skip intro button over the video, ready to press with OK (#122)

Date: 2026-12
Files: `src/features/player/presentation/tv-skip-button.tsx`, `src/features/player/presentation/player-screen.tsx`, `src/features/player/presentation/hooks/use-skip-data.ts`, `src/features/player/domain/skip-button.ts`, `src/features/player/domain/hidden-controls-keys.ts`, `tests/skip-button.test.ts`, `tests/hidden-controls-keys.test.ts`

## 2026-12 (floating Skip intro / Skip outro, issue #81)

- **The button** (new `src/features/player/presentation/tv-skip-button.tsx`): in Seanime Tenji,
  Skip intro / Skip outro was only a pill in the TV controls row, shown for the first 15
  seconds of the opening. On the TV it is now also a single button over the video in the
  bottom-right corner, with no card and no controls bar, that takes the focus as it shows, so
  one OK press skips. It fades out (a CSS transition on webOS) when the segment ends or once
  used. It sits above the subtitle area (two lines of bottom subtitles at the chosen size, at
  least the bottom 22 % of the screen), so the subtitle renderers are left alone.
- **When it shows** (new `src/features/player/domain/skip-button.ts`,
  `src/features/player/presentation/hooks/use-skip-data.ts`): for the whole opening or ending,
  not only its first 15 seconds (the TV controls pill and the Yellow key follow the same rule;
  the phone's small button keeps its first 15 seconds, `phoneSkipShown`, since it sits low
  over the subtitles and can't be put away); never with *Auto skip OP / ED* on, while Up next
  shows (the card wins), with the controls open (the pill is in their row) or over a panel,
  prompt or dialog ("Direct play failed" included).
  Used or dismissed with Back, it stays away for that segment until the time leaves it.
- **Keys** (new `src/features/player/domain/hidden-controls-keys.ts`,
  `src/features/player/presentation/player-screen.tsx`): what each key does with the controls
  hidden is now one pure rule. OK on the floating button skips and never also plays or
  pauses, and right after a skip the same OK neither opens the controls nor pauses (one press
  reaching both the key handler and the button, in either order, skips once); left/right
  still seek, up/down show the controls, Back shows the controls and puts the button away.
  While the button shows, the controls' hidden focus target steps aside, and takes the focus
  back when the button goes.
- Tests in `tests/skip-button.test.ts` and `tests/hidden-controls-keys.test.ts`; doc in
  `docs/features/episode-tags.md#skip-intro-and-skip-outro`, `docs/features/player-code.md`,
  `docs/features/remote-and-navigation.md` and `webos/README.md`.
