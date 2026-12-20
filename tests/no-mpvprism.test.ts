import assert from "node:assert/strict"
import { readFileSync } from "node:fs"
import path from "node:path"
import test from "node:test"

// #119: the server always opens direct streams in its video core now (server #225), so it never
// sends the "mpvcore" open-and-await event and the TV's MpvPrism warning can't show. It was
// removed; this reads the player's source (the session can't run here) so it doesn't come back.

const root = path.join(import.meta.dirname, "..")
const read = (file: string) => readFileSync(path.join(root, file), "utf8")

test("the player no longer listens for the server's mpvcore event or warns about MpvPrism", () => {
    for (const file of ["src/features/player/infrastructure/session.ts", "src/lib/player/direct-stream.ts"]) {
        const text = read(file)
        assert.doesNotMatch(text, /MPVCORE_EVENT|"mpvcore"|MpvPrism/, file)
    }
})

test("the direct stream events the TV still needs are kept", () => {
    const text = read("src/lib/player/direct-stream.ts")
    assert.match(text, /export const NATIVE_PLAYER_EVENT = "native-player"/)
    assert.match(read("src/features/player/infrastructure/session.ts"), /message\.type === NATIVE_PLAYER_EVENT/)
})
