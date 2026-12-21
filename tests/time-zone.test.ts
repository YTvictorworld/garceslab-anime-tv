import assert from "node:assert/strict"
import test from "node:test"
import { formatAiringTime } from "../src/components/tv/tv-upcoming-episodes.ts"
import { upNextAiringNote } from "../src/lib/player/next-episode-availability.ts"
import { dayKey, formatAiringClock, groupScheduleByDay } from "../src/features/schedule/domain/schedule-days.ts"
import {
    appTimeZone,
    AUTOMATIC_TIME_ZONE,
    BUILT_IN_TIME_ZONES,
    formatUtcOffset,
    isValidTimeZone,
    resolveTimeZone,
    SUGGESTED_TIME_ZONES,
    timeZoneCity,
    timeZoneGroups,
    timeZoneOffsetLabel,
    timeZoneOffsetMinutes,
    timeZoneSettingLabel,
} from "../src/lib/time-zone.ts"

const SANTO_DOMINGO = "America/Santo_Domingo"
const ADAK = "America/Adak"
const NEW_YORK = "America/New_York"
// Tuesday 2026-12-01 12:00 UTC: 08:00 in Santo Domingo, 02:00 in Adak.
const NOW = Date.parse("2026-12-01T12:00:00Z")
// Wednesday 2026-12-02 05:00 UTC: 01:00 Wednesday in Santo Domingo, 19:00 Tuesday in Adak.
const EPISODE = Date.parse("2026-12-02T05:00:00Z")

/** Runs `fn` as if the TV were set to `zone` (Node re-reads TZ when it changes). */
function onTVSetTo<T>(zone: string, fn: () => T): T {
    const previous = process.env.TZ
    process.env.TZ = zone
    try {
        return fn()
    } finally {
        if (previous === undefined) delete process.env.TZ
        else process.env.TZ = previous
    }
}

function withBuildZone<T>(zone: string | undefined, fn: () => T): T {
    const previous = process.env.EXPO_PUBLIC_TV_TIME_ZONE
    if (zone === undefined) delete process.env.EXPO_PUBLIC_TV_TIME_ZONE
    else process.env.EXPO_PUBLIC_TV_TIME_ZONE = zone
    try {
        return fn()
    } finally {
        if (previous === undefined) delete process.env.EXPO_PUBLIC_TV_TIME_ZONE
        else process.env.EXPO_PUBLIC_TV_TIME_ZONE = previous
    }
}

test("precedence: the setting, then the build option, then the TV's zone", () => {
    assert.deepEqual(resolveTimeZone({ setting: SANTO_DOMINGO, build: NEW_YORK, device: ADAK }), {
        zone: SANTO_DOMINGO, source: "setting", name: SANTO_DOMINGO, ignoredSetting: null,
    })
    assert.deepEqual(resolveTimeZone({ setting: AUTOMATIC_TIME_ZONE, build: NEW_YORK, device: ADAK }), {
        zone: NEW_YORK, source: "build", name: NEW_YORK, ignoredSetting: null,
    })
    // Automatic without a build option: the formatters get no zone, i.e. the TV's.
    assert.deepEqual(resolveTimeZone({ setting: AUTOMATIC_TIME_ZONE, build: undefined, device: ADAK }), {
        zone: undefined, source: "device", name: ADAK, ignoredSetting: null,
    })
})

test("precedence with the real build option and TV zone", () => {
    onTVSetTo(ADAK, () => {
        withBuildZone(undefined, () => {
            assert.equal(appTimeZone(SANTO_DOMINGO), SANTO_DOMINGO)
            assert.equal(appTimeZone(""), undefined)
            assert.equal(resolveTimeZone({ setting: "" }).name, ADAK)
        })
        withBuildZone(NEW_YORK, () => {
            assert.equal(appTimeZone(SANTO_DOMINGO), SANTO_DOMINGO, "the setting beats the build")
            assert.equal(appTimeZone(""), NEW_YORK, "the build beats the TV")
        })
    })
})

test("a stored zone the TV doesn't know falls back safely", () => {
    for (const bad of ["Mars/Olympus_Mons", "America/Santo Domingo", "not a zone", 42, null, undefined]) {
        assert.equal(isValidTimeZone(bad), false, String(bad))
    }
    const withBuild = resolveTimeZone({ setting: "Mars/Olympus_Mons", build: NEW_YORK, device: ADAK })
    assert.equal(withBuild.zone, NEW_YORK)
    assert.equal(withBuild.ignoredSetting, "Mars/Olympus_Mons")
    const withoutBuild = resolveTimeZone({ setting: "Mars/Olympus_Mons", build: undefined, device: ADAK })
    assert.equal(withoutBuild.zone, undefined)
    assert.equal(withoutBuild.source, "device")
    // A broken build option is skipped too.
    assert.equal(resolveTimeZone({ setting: "", build: "Nowhere/Land", device: ADAK }).source, "device")
    // The formatters never throw on it either.
    assert.doesNotThrow(() => formatAiringTime(EPISODE / 1000, appTimeZone("Mars/Olympus_Mons")))
})

test("the same instant in Santo Domingo and in Adak", () => {
    assert.equal(formatAiringTime(EPISODE / 1000, appTimeZone(SANTO_DOMINGO)), "Wed, Dec 2, 1:00 AM")
    assert.equal(formatAiringTime(EPISODE / 1000, appTimeZone(ADAK)), "Tue, Dec 1, 7:00 PM")
    assert.equal(formatAiringClock(EPISODE, appTimeZone(SANTO_DOMINGO)), "1:00 AM")
    assert.equal(formatAiringClock(EPISODE, appTimeZone(ADAK)), "7:00 PM")
    // A TV set to Adak with the setting on Automatic shows Adak's time; choosing Santo Domingo fixes it.
    onTVSetTo(ADAK, () => withBuildZone(undefined, () => {
        assert.equal(formatAiringTime(EPISODE / 1000, appTimeZone("")), "Tue, Dec 1, 7:00 PM")
        assert.equal(formatAiringTime(EPISODE / 1000, appTimeZone(SANTO_DOMINGO)), "Wed, Dec 2, 1:00 AM")
    }))
})

test("schedule day boundary: 05:00 UTC is tomorrow in Santo Domingo and today in Adak", () => {
    const item = { mediaId: 1, episodeNumber: 5, title: "Show", dateTime: new Date(EPISODE).toISOString() }
    assert.equal(dayKey(EPISODE, appTimeZone(SANTO_DOMINGO)), "2026-12-02")
    assert.equal(dayKey(EPISODE, appTimeZone(ADAK)), "2026-12-01")

    const dayOf = (timeZone: string | undefined) =>
        groupScheduleByDay([item], { now: NOW, timeZone }).find(day => day.items.length > 0)

    const santoDomingo = dayOf(appTimeZone(SANTO_DOMINGO))
    assert.equal(santoDomingo?.label, "Tomorrow")
    assert.equal(santoDomingo?.key, "2026-12-02")

    const adak = dayOf(appTimeZone(ADAK))
    assert.equal(adak?.label, "Today")
    assert.equal(adak?.key, "2026-12-01")

    // With the TV on Adak, Automatic puts it on Today and the setting moves it to Tomorrow.
    onTVSetTo(ADAK, () => withBuildZone(undefined, () => {
        assert.equal(dayOf(appTimeZone(""))?.label, "Today")
        assert.equal(dayOf(appTimeZone(SANTO_DOMINGO))?.label, "Tomorrow")
    }))
})

test("the Up next note uses the chosen time zone", () => {
    const offer = { episodeNumber: 1128, airingAt: EPISODE / 1000 }
    assert.equal(upNextAiringNote(offer, appTimeZone(SANTO_DOMINGO)), "Episode 1128 airs Wed, Dec 2, 1:00 AM")
    assert.equal(upNextAiringNote(offer, appTimeZone(ADAK)), "Episode 1128 airs Tue, Dec 1, 7:00 PM")
    onTVSetTo(ADAK, () => withBuildZone(undefined, () => {
        assert.equal(upNextAiringNote(offer, appTimeZone(SANTO_DOMINGO)), "Episode 1128 airs Wed, Dec 2, 1:00 AM")
    }))
})

test("offsets, also across daylight saving and for half hours", () => {
    assert.equal(timeZoneOffsetMinutes(SANTO_DOMINGO, NOW), -240)
    assert.equal(timeZoneOffsetLabel(SANTO_DOMINGO, NOW), "UTC-4")
    assert.equal(timeZoneOffsetLabel(SANTO_DOMINGO, Date.parse("2026-07-01T12:00:00Z")), "UTC-4", "no DST in Santo Domingo")
    assert.equal(timeZoneOffsetLabel(ADAK, NOW), "UTC-10")
    assert.equal(timeZoneOffsetLabel(ADAK, Date.parse("2026-07-01T12:00:00Z")), "UTC-9")
    assert.equal(timeZoneOffsetLabel(NEW_YORK, NOW), "UTC-5", "New York is an hour off from Santo Domingo in winter")
    assert.equal(timeZoneOffsetLabel("Asia/Kolkata", NOW), "UTC+5:30")
    assert.equal(timeZoneOffsetLabel("UTC", NOW), "UTC")
    // Around midnight in the zone (some engines print hour 24).
    assert.equal(timeZoneOffsetMinutes(SANTO_DOMINGO, Date.parse("2026-12-02T04:00:00Z")), -240)
    assert.equal(formatUtcOffset(-570), "UTC-9:30")
})

test("Settings shows which zone Automatic uses, so a wrong TV zone is visible", () => {
    assert.equal(
        timeZoneSettingLabel(resolveTimeZone({ setting: "", build: undefined, device: ADAK }), NOW),
        "Automatic (America/Adak, UTC-10)",
    )
    assert.equal(
        timeZoneSettingLabel(resolveTimeZone({ setting: "", build: SANTO_DOMINGO, device: ADAK }), NOW),
        "Automatic (America/Santo_Domingo, UTC-4, set by this build)",
    )
    assert.equal(
        timeZoneSettingLabel(resolveTimeZone({ setting: SANTO_DOMINGO, build: undefined, device: ADAK }), NOW),
        "America/Santo_Domingo (UTC-4)",
    )
    // The real TV zone (TZ) is what Automatic reports.
    onTVSetTo(ADAK, () => withBuildZone(undefined, () => {
        assert.equal(timeZoneSettingLabel(resolveTimeZone({ setting: "" }), NOW), "Automatic (America/Adak, UTC-10)")
    }))
})

test("the list: suggested zones first with the Caribbean on top, then regions by offset", () => {
    const groups = timeZoneGroups({ now: NOW, available: [...BUILT_IN_TIME_ZONES] })
    assert.equal(groups[0].title, "Suggested")
    assert.equal(groups[0].zones[0].id, SANTO_DOMINGO)
    assert.equal(groups[0].zones[0].city, "Santo Domingo")
    assert.equal(groups[0].zones[0].offsetLabel, "UTC-4")
    assert.deepEqual(groups[0].zones.map(zone => zone.id), [...SUGGESTED_TIME_ZONES])

    const titles = groups.map(group => group.title)
    assert.deepEqual(titles, ["Suggested", "Americas", "Atlantic", "Europe", "Africa", "Asia", "Australia & Pacific", "Other"])
    const americas = groups.find(group => group.title === "Americas")!
    assert.ok(americas.zones.some(zone => zone.id === ADAK), "the TV's zone can be picked too")
    for (let i = 1; i < americas.zones.length; i++) {
        assert.ok(americas.zones[i - 1].offsetMinutes <= americas.zones[i].offsetMinutes, "sorted by offset")
    }
    // Every built-in zone is in the list (Node knows them all), once per region.
    const listed = groups.slice(1).flatMap(group => group.zones.map(zone => zone.id))
    assert.equal(new Set(listed).size, listed.length)
    assert.equal(listed.length, BUILT_IN_TIME_ZONES.length)
    assert.equal(timeZoneCity("America/Argentina/Buenos_Aires"), "Buenos Aires")
})

test("the list uses the platform's zones, skips unknown and legacy names, and keeps the current choice", () => {
    const groups = timeZoneGroups({
        now: NOW,
        available: ["Europe/Madrid", "Mars/Olympus_Mons", "EST", "Etc/GMT+4", "Indian/Maldives", "Europe/Madrid"],
        current: "Pacific/Kiritimati",
    })
    assert.equal(groups[0].zones[0].id, "Pacific/Kiritimati", "a choice made on another TV stays visible")
    assert.equal(groups[0].zones[0].offsetLabel, "UTC+14")
    const rest = groups.slice(1)
    assert.deepEqual(rest.map(group => [group.title, group.zones.map(zone => zone.id)]), [
        ["Europe", ["Europe/Madrid"]],
        ["Indian Ocean", ["Indian/Maldives"]],
    ])
    // An unknown current choice isn't added.
    assert.equal(timeZoneGroups({ now: NOW, available: [], current: "Mars/Olympus_Mons" })[0].zones[0].id, SANTO_DOMINGO)
})
