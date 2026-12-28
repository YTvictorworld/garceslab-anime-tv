import assert from "node:assert/strict"
import test from "node:test"
import {
    changedSyncedPlayerPrefs,
    createPlayerPrefsSync,
    effectiveServerPrefs,
    mergeServerPlayerPrefs,
    pickSyncedPlayerPrefs,
    serverHasSharedPrefs,
    splitPlayerPrefsPatch,
    splitSharedPatch,
    SYNCED_PLAYER_PREF_KEYS,
} from "../src/features/player/domain/player-prefs-sync.ts"

const local = {
    speed: 1,
    subtitleFontSize: 48,
    preferredAudioLanguages: "jpn",
    preferredSubtitleLanguages: "eng",
    autoNextEpisode: true,
    wyzieApiKey: "secret",
    externalPlayerTemplate: null,
    androidVideoOutput: "gpu-next",
    subtitleDelay: 0.5,
}

test("only profile preferences are synced, never device ones", () => {
    const picked = pickSyncedPlayerPrefs(local) as Record<string, unknown>
    assert.equal(picked.preferredAudioLanguages, "jpn")
    assert.equal(picked.subtitleFontSize, 48)
    for (const key of ["wyzieApiKey", "externalPlayerTemplate", "androidVideoOutput", "subtitleDelay"]) {
        assert.equal(key in picked, false, key)
        assert.equal(SYNCED_PLAYER_PREF_KEYS.includes(key as never), false, key)
    }
    assert.deepEqual(pickSyncedPlayerPrefs({ speed: "fast", subtitleFontSize: Number.NaN }), {})
})

test("the profile's saved values replace the device's, wrong types are ignored", () => {
    const merged = mergeServerPlayerPrefs(local, { preferredAudioLanguages: "spa", speed: "x" as never })
    assert.equal(merged.preferredAudioLanguages, "spa")
    assert.equal(merged.speed, 1)
    assert.equal(merged.wyzieApiKey, "secret")
    assert.equal(mergeServerPlayerPrefs(local, null), local)
})

test("changes are the synced values that differ", () => {
    assert.equal(changedSyncedPlayerPrefs({ speed: 1 }, { speed: 1 }), null)
    assert.deepEqual(changedSyncedPlayerPrefs({ speed: 1, autoPlay: true }, { speed: 1.5, autoPlay: true }), { speed: 1.5 })
})

function fakeDeps(server: Record<string, unknown> | null | Error) {
    let store: Record<string, unknown> = { ...local }
    const saved: unknown[] = []
    const timers: Array<() => void> = []
    return {
        saved,
        timers,
        store: () => store,
        deps: {
            fetchPrefs: async () => {
                if (server instanceof Error) throw server
                return server ? { tv: server } : {}
            },
            savePrefs: async (tv: unknown) => {
                saved.push(tv)
            },
            getLocal: () => store,
            setLocal: (next: Record<string, unknown>) => {
                store = next
            },
            schedule: (fn: () => void) => {
                timers.push(fn)
                return () => {
                    const i = timers.indexOf(fn)
                    if (i >= 0) timers.splice(i, 1)
                }
            },
        },
        edit: (update: Record<string, unknown>) => {
            store = { ...store, ...update }
        },
    }
}

test("entering a profile loads its preferences, then saves only changes", async () => {
    const f = fakeDeps({ preferredSubtitleLanguages: "spa", subtitleFontSize: 60 })
    const sync = createPlayerPrefsSync(f.deps)
    assert.equal(await sync.load(), true)
    assert.equal(f.store().preferredSubtitleLanguages, "spa")
    assert.equal(f.store().subtitleFontSize, 60)
    assert.equal(f.store().wyzieApiKey, "secret")
    assert.equal(f.saved.length, 0, "loading doesn't save")

    // Applying the server's values is not a change.
    sync.localChanged()
    f.timers.shift()?.()
    assert.equal(f.saved.length, 0)

    f.edit({ speed: 1.25 })
    sync.localChanged()
    f.edit({ speed: 1.5 })
    sync.localChanged()
    assert.equal(f.timers.length, 1, "debounced")
    f.timers.shift()?.()
    assert.deepEqual(f.saved, [{ speed: 1.5 }])

    // A device-only change is not sent.
    f.edit({ wyzieApiKey: "other" })
    sync.localChanged()
    f.timers.shift()?.()
    assert.equal(f.saved.length, 1)
})

test("a profile without saved preferences takes this TV's as its first copy", async () => {
    const f = fakeDeps(null)
    const sync = createPlayerPrefsSync(f.deps)
    await sync.load()
    assert.equal(f.saved.length, 1)
    const first = f.saved[0] as Record<string, unknown>
    assert.equal(first.preferredAudioLanguages, "jpn")
    assert.equal("wyzieApiKey" in first, false)
})

test("an old server keeps the device's preferences and never saves", async () => {
    const f = fakeDeps(new Error("404"))
    const sync = createPlayerPrefsSync(f.deps)
    assert.equal(await sync.load(), false)
    f.edit({ speed: 2 })
    sync.localChanged()
    assert.equal(f.timers.length, 0)
    assert.equal(f.saved.length, 0)
})

test("after leaving the profile nothing is saved to it", async () => {
    const f = fakeDeps({ speed: 1 })
    const sync = createPlayerPrefsSync(f.deps)
    await sync.load()
    f.edit({ speed: 2 })
    sync.localChanged()
    sync.stop()
    assert.equal(f.timers.length, 0)
    assert.equal(f.saved.length, 0)
    assert.equal(sync.isLoaded(), false)
})

// Garceslab Anime: Settings → Time zone follows the profile with the other preferences.
test("the time zone choice follows the profile: loaded from it, saved back, Automatic too", async () => {
    const f = fakeDeps({ timeZone: "America/Santo_Domingo", speed: 1 })
    const sync = createPlayerPrefsSync(f.deps)
    await sync.load()
    assert.equal(f.store().timeZone, "America/Santo_Domingo", "another TV's choice is applied here")

    f.edit({ timeZone: "America/Adak" })
    sync.localChanged()
    f.timers.shift()?.()
    assert.deepEqual(f.saved, [{ timeZone: "America/Adak" }])

    // Back to Automatic ("") is a choice the profile keeps too.
    f.edit({ timeZone: "" })
    sync.localChanged()
    f.timers.shift()?.()
    assert.deepEqual(f.saved, [{ timeZone: "America/Adak" }, { timeZone: "" }])
    assert.deepEqual(mergeServerPlayerPrefs({ timeZone: "America/Adak" }, { timeZone: "" }), { timeZone: "" })
})

test("the time zone is sent on its own, so an older server that refuses it still saves the rest", async () => {
    assert.deepEqual(splitPlayerPrefsPatch({ speed: 1.5, timeZone: "America/Santo_Domingo" }), [
        { speed: 1.5 },
        { timeZone: "America/Santo_Domingo" },
    ])
    assert.deepEqual(splitPlayerPrefsPatch({ timeZone: "" }), [{ timeZone: "" }])
    assert.deepEqual(splitPlayerPrefsPatch({ speed: 2 }), [{ speed: 2 }])

    // An older server: any request with timeZone is refused (unknown field).
    const f = fakeDeps({ speed: 1 })
    const accepted: unknown[] = []
    f.deps.savePrefs = async (tv: unknown) => {
        f.saved.push(tv)
        if (tv && typeof tv === "object" && "timeZone" in tv) throw new Error("400 unknown field timeZone")
        accepted.push(tv)
    }
    const sync = createPlayerPrefsSync(f.deps)
    await sync.load()
    f.edit({ speed: 1.5, timeZone: "America/Santo_Domingo" })
    sync.localChanged()
    f.timers.shift()?.()
    await new Promise(resolve => setImmediate(resolve))
    assert.deepEqual(accepted, [{ speed: 1.5 }])
    assert.equal(f.store().timeZone, "America/Santo_Domingo", "the choice stays on this TV")

    // First copy of a profile with nothing saved: also split.
    const g = fakeDeps(null)
    g.edit({ timeZone: "America/Santo_Domingo" })
    await createPlayerPrefsSync(g.deps).load()
    assert.equal(g.saved.length, 2)
    assert.equal("timeZone" in (g.saved[0] as Record<string, unknown>), false)
    assert.deepEqual(g.saved[1], { timeZone: "America/Santo_Domingo" })
})

test("a time zone of the wrong type from the server is ignored", () => {
    assert.deepEqual(mergeServerPlayerPrefs({ timeZone: "America/Adak" }, { timeZone: 4 as never }), { timeZone: "America/Adak" })
})

/** A newer server (#393): GET answers "shared" next to "tv"; writes of the four go there. */
function sharedDeps(answer: Record<string, unknown>) {
    let store: Record<string, unknown> = { ...local }
    const tvSaved: unknown[] = []
    const sharedSaved: unknown[] = []
    const timers: Array<() => void> = []
    return {
        tvSaved,
        sharedSaved,
        timers,
        store: () => store,
        edit: (update: Record<string, unknown>) => {
            store = { ...store, ...update }
        },
        deps: {
            fetchPrefs: async () => answer,
            savePrefs: async (tv: unknown) => {
                tvSaved.push(tv)
            },
            saveShared: async (shared: unknown) => {
                sharedSaved.push(shared)
            },
            getLocal: () => store,
            setLocal: (next: Record<string, unknown>) => {
                store = next
            },
            schedule: (fn: () => void) => {
                timers.push(fn)
                return () => {}
            },
        },
    }
}

test("shared preferences: the four come from \"shared\" (set on the web), the rest from \"tv\"", async () => {
    const f = sharedDeps({
        shared: { preferredSubtitleLanguages: "es-419,spa", skipFillerEpisodes: true, timeZone: "" },
        tv: { preferredSubtitleLanguages: "eng", subtitleFontSize: 40, preferredAudioLanguages: "jpn" },
    })
    await createPlayerPrefsSync(f.deps).load()
    assert.equal(f.store().preferredSubtitleLanguages, "es-419,spa")
    assert.equal(f.store().skipFillerEpisodes, true)
    assert.equal(f.store().timeZone, "")
    // Missing from "shared": the TV's copy.
    assert.equal(f.store().preferredAudioLanguages, "jpn")
    assert.equal(f.store().subtitleFontSize, 40)
})

test("shared preferences: a change of the four is saved in \"shared\", the rest in \"tv\"", async () => {
    const f = sharedDeps({ shared: { skipFillerEpisodes: false }, tv: { subtitleFontSize: 40 } })
    const sync = createPlayerPrefsSync(f.deps)
    await sync.load()
    f.edit({ preferredSubtitleLanguages: "spa", timeZone: "America/Lima", subtitleFontSize: 52 })
    sync.localChanged()
    f.timers.shift()!()
    assert.deepEqual(f.sharedSaved, [{ preferredSubtitleLanguages: "spa", timeZone: "America/Lima" }])
    assert.deepEqual(f.tvSaved, [{ subtitleFontSize: 52 }])
})

test("shared preferences: a profile without shared values (no \"shared\" key, the server leaves it out when empty) saves its first copy in \"tv\", which the server maps into the shared values", async () => {
    // The server omits an empty "shared"; it then answers like an older server, and the TV's own
    // section is the way in (the server copies the four into "shared" from a "tv" write).
    const f = sharedDeps({})
    await createPlayerPrefsSync(f.deps).load()
    assert.deepEqual(f.sharedSaved, [])
    const tv = f.tvSaved[0] as Record<string, unknown>
    assert.equal(tv.preferredSubtitleLanguages, "eng")
    assert.equal(tv.preferredAudioLanguages, "jpn")
})

test("shared preferences: once the profile has a shared value, the four are written to \"shared\"", async () => {
    const f = sharedDeps({ shared: { preferredSubtitleLanguages: "spa" }, tv: { subtitleFontSize: 40 } })
    const sync = createPlayerPrefsSync(f.deps)
    await sync.load()
    f.edit({ preferredAudioLanguages: "eng" })
    sync.localChanged()
    f.timers.shift()!()
    assert.deepEqual(f.sharedSaved, [{ preferredAudioLanguages: "eng" }])
    assert.deepEqual(f.tvSaved, [])
})

test("shared preferences: an older server (no \"shared\") keeps everything in \"tv\", as before", async () => {
    const f = sharedDeps({ tv: { subtitleFontSize: 40 } })
    const sync = createPlayerPrefsSync(f.deps)
    await sync.load()
    f.edit({ preferredSubtitleLanguages: "spa" })
    sync.localChanged()
    f.timers.shift()!()
    assert.deepEqual(f.sharedSaved, [])
    assert.deepEqual(f.tvSaved, [{ preferredSubtitleLanguages: "spa" }])
})

test("shared preferences: helpers", () => {
    assert.equal(serverHasSharedPrefs({ tv: {} }), false)
    assert.equal(serverHasSharedPrefs({ shared: null }), true)
    assert.deepEqual(effectiveServerPrefs({ tv: { timeZone: "UTC" }, shared: { timeZone: 5 as never } }), { timeZone: "UTC" })
    assert.deepEqual(splitSharedPatch({ speed: 1.5, skipFillerEpisodes: false }), { shared: { skipFillerEpisodes: false }, tv: { speed: 1.5 } })
    assert.deepEqual(splitSharedPatch({ speed: 1 }), { shared: null, tv: { speed: 1 } })
})
