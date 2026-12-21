import assert from "node:assert/strict"
import { readFileSync } from "node:fs"
import test from "node:test"
import { APP_TABS, TV_TAB_SCREEN_OPTIONS } from "../src/composition/tabs/tab-config.ts"
import { createTabMountCounter } from "../src/composition/tabs/tab-mounts.ts"

test("the tabs, in the nav bar's order, as before the move to src/composition/tabs", () => {
    assert.deepEqual(APP_TABS.map(tab => [tab.name, tab.displayName, tab.show]), [
        ["(library)", "Anime", true],
        ["schedule", "Schedule", true],
        ["discover", "Discover", true],
        ["(profile)", "Profile", true],
        ["my-lists", "My Lists", false],
    ])
})

test("the TV's tabs mount on first visit and are never unmounted when switching", () => {
    // lazy is the navigator's default; nothing unmounts a tab (no unmountOnBlur / popToTopOnBlur).
    assert.deepEqual(TV_TAB_SCREEN_OPTIONS, { headerShown: false, animation: "none", lazy: true, tabBarStyle: { display: "none" } })
    const layout = readFileSync(new URL("../src/composition/tabs/tab-layout.tsx", import.meta.url), "utf8")
    assert.match(layout, /detachInactiveScreens\s+screenOptions=\{TV_TAB_SCREEN_OPTIONS\}/)
    assert.doesNotMatch(layout, /unmountOnBlur|popToTopOnBlur|activityEnabled/)
    // The route only imports the layout.
    const route = readFileSync(new URL("../app/(app)/(tabs)/_layout.tsx", import.meta.url), "utf8")
    assert.match(route, /import \{ TabLayout \} from "@\/composition\/tabs"/)
    assert.match(route, /initialRouteName: "\(library\)"/)
})

test("the mount counter: a tab that stays mounted counts 1, a rebuilt one more", () => {
    const counter = createTabMountCounter()
    assert.equal(counter.count("discover"), 0)
    assert.equal(counter.mounted("discover"), 1)
    assert.equal(counter.mounted("schedule"), 1)
    assert.equal(counter.mounted("discover"), 2)
    assert.equal(counter.count("discover"), 2)
})
