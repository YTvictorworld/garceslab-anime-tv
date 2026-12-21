import assert from "node:assert/strict"
import { test } from "node:test"
import { avatarImageUrl } from "../src/features/profiles/contracts/index.ts"

// The avatar URL helper moved from the API hooks into the profiles feature's
// domain (T-07); the nav bar, Settings and the profile screens use it.

test("an avatar path becomes a URL on the connected server", () => {
    assert.equal(avatarImageUrl("http://tv.local:43211", "/profile-avatars/fox.png"), "http://tv.local:43211/profile-avatars/fox.png")
    assert.equal(avatarImageUrl("http://tv.local:43211/", "profile-avatars/fox.png"), "http://tv.local:43211/profile-avatars/fox.png")
})

test("an absolute avatar URL is kept as it is", () => {
    assert.equal(avatarImageUrl("http://tv.local:43211", "https://cdn.example/fox.png"), "https://cdn.example/fox.png")
})

test("no server or no path gives no image", () => {
    assert.equal(avatarImageUrl(null, "/profile-avatars/fox.png"), null)
    assert.equal(avatarImageUrl("http://tv.local:43211", undefined), null)
    assert.equal(avatarImageUrl("", ""), null)
})
