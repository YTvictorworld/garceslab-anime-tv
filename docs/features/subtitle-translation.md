# Spanish subtitles translated by the server
<!-- summary: The server's automatic Spanish translation as a subtitle track on the TV: "Español latino (traducción automática)" in the subtitle list with its progress, lines filling in as they are translated, the automatic switch for profiles that want it, never over your own pick -->

When an episode's file has no Spanish subtitles, the Garceslab Anime server can translate the
file's text subtitles (usually English) into Latin American Spanish with a local language model
(the server's `subtranslate` module, plan F5 / T-12). The TV shows that translation as one more
subtitle track.

## What you notice

- **A new track in the subtitle list:** "Español latino (traducción automática)", after the
  file's own tracks. While the server is still making it, the list says how far it is:
  - "· traduciendo..." while the server is still reading the file's subtitles (their total still
    grows, so a percentage could go down; it isn't shown yet);
  - "· 42 %" once the total is known;
  - just the name once it is done; "· no disponible" while the translation server is down.
- **The lines fill in as they are translated.** A part not translated yet shows the original
  line in dimmed italics (when the server is set to show originals), replaced by the
  translation as soon as it comes, at the same place; the original and the translation never
  show together.
- **The switch to it is automatic** for a profile with "translate subtitles automatically" on
  (the profile's `autoTranslateSubtitles`, set on the server) whose subtitle languages put Spanish
  before the file's own languages (the default list does): the episode starts with the file's
  usual track (English, say), and the player switches **once** to the translation as soon as it
  has translated lines around where you are watching.
- **Your own pick is never changed.** Picking any track, or Off, in the subtitle list stops the
  automatic switch for the rest of the episode. A profile with automatic translation off still
  sees the track (when another profile started it) and can pick it, but the player never picks
  it by itself.
- A file with Spanish subtitles, without text subtitles to translate from, or with the
  translation off on the server shows nothing new.

## How it works

- The server says which translation belongs to the file in the debrid link's event
  (`external-player-open-url`, field `subtitleTranslation`: the job's state, id, progress and the
  generated track: number 90001, title, `es-419`, codec and ASS header), for direct play. A
  stream played through the server (the relay, or a converted stream) gets the same state in
  `native-player-subtitle-translation` (server ≥ 1.3.0: `{mediaId, episodeNumber,
  subtitleTranslation}`, only to the TV that started it, up to a couple of minutes later),
  matched by anime and episode. One kept from before the last stream start is another release's
  and is ignored; once the playback has a job, a later announcement doesn't replace it (each start
  makes a new playback).
- **A job that starts later** (a release with only image subtitles, whose text the server reads
  by OCR first; or a state that came too late for the link): the server sends the job's
  `subtitle-translation` events to this TV; the TV checks the job is this episode's
  (`GET /api/v1/subtranslate/jobs?mediaId=`) and asks for its track (`GET /jobs/:id`), and the
  track is added to the subtitle list while the episode plays. Another episode's job is looked
  up once and left alone.
- The TV asks `GET /api/v1/subtranslate/jobs/:id/lines?since=<seq>` for the lines it doesn't have
  (all of them first), when the job's websocket events (`subtitle-translation`,
  `subtitle-translation-chunk`, sent only to the devices watching the job) say there are newer
  ones: one request at a time, a second one after it if asked meanwhile. While the job runs it
  also checks `GET /api/v1/subtranslate/jobs/:id` every 20 s, in case an event was missed.
- A failed request is retried after 5 s, doubling up to 60 s. A permanent `4xx` answer (the job
  was deleted, the profile can't see it), except `408` and `429`, stops the requests; the lines so
  far stay.
- After a seek, a pause or a resume the TV sends `POST /api/v1/subtranslate/jobs/:id/position`
  while the job runs, so the server translates that part first.
- The lines are keyed by their ReadOrder: a translated line replaces the dimmed original with
  the same ReadOrder (the web player's streamed lines take an `id`; a later line with the same
  id replaces the earlier one, and libass reads the track again when it already had it, at
  most once every 2 s: a later re-read waits, with the track's new lines).
- The percentage is shown only once a `lines` answer says `complete: true` (every line of the
  source is known) or the job is done.

## Code

- `src/features/subtitle-translation/`: `domain/translation-track.ts` (the server's types, the
  label, the lines as the player takes them, "translated lines near the position"),
  `domain/translated-track-session.ts` (the session: lines, events, retries, position, the merge
  into the file's streamed subtitles), `application/use-translated-track.ts` (made per playback,
  follows the websocket), `infrastructure/subtitle-translation-api.ts` (the routes), plugged in by
  `src/composition/providers/subtitle-translation-provider.tsx`.
- The player: `src/features/player/domain/translated-subtitle-pick.ts` (the automatic switch and
  the label in the list), `presentation/hooks/use-mpv-player.ts` (the usual start-up choice
  leaves the translated track out; the switch), `src/lib/player/web-playback-plan.web.ts` (adds
  the track to direct play), `infrastructure/session.ts` (reads `subtitleTranslation`).
- The web player: `modules/expo-mpv-player/src/web/web-video-player.ts` and `streamed-lines.ts`
  (replacing a streamed line by id; `streamNumber` on subtitle tracks).

Tests: `tests/subtitle-translation.test.ts`.

## Not yet (server follow-ups)

- The job's status (`/status`, the event) doesn't say whether its total is final; the TV reads it
  from the `lines` answer's `complete`. A `totalFinal` field in the status would let the label
  switch to the percentage without waiting for a lines answer.
- "Translate now" for a file without a job, the "Translating subtitles…" wait before play, and a
  status chip are later steps of F5.
