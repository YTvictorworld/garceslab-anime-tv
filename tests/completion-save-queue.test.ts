import assert from "node:assert/strict"
import test from "node:test"
import {
    COMPLETION_MAX_AGE_MS,
    COMPLETION_MAX_ATTEMPTS,
    COMPLETION_RETRIES_PER_RUN,
    COMPLETION_RETRY_DELAYS_MS,
    type CompletionSaveDeps,
    type CompletionSaveOutcome,
    completionRetryDelayMs,
    completionSaveKey,
    createCompletionSaveQueue,
    isPermanentCompletionFailure,
    listHasEpisode,
    parseCompletionQueue,
    type PendingCompletionSave,
} from "../src/features/player/domain/completion-save-queue.ts"

/** Fake clock and timers: advance() runs the timers that are due, in order. */
function fakeClock(start = 1_000_000) {
    let now = start
    let nextId = 1
    const timers = new Map<number, { at: number; fn: () => void }>()
    return {
        now: () => now,
        setTimer: (fn: () => void, ms: number) => {
            const id = nextId++
            timers.set(id, { at: now + ms, fn })
            return id
        },
        clearTimer: (handle: unknown) => {
            timers.delete(handle as number)
        },
        pendingTimers: () => timers.size,
        nextDelay: () => Math.min(...Array.from(timers.values()).map(t => t.at - now)),
        async advance(ms: number) {
            const target = now + ms
            for (;;) {
                await settle()
                const due = Array.from(timers.entries())
                    .filter(([, t]) => t.at <= target)
                    .sort((a, b) => a[1].at - b[1].at)[0]
                if (!due) break
                timers.delete(due[0])
                now = due[1].at
                due[1].fn()
                await settle()
            }
            now = target
            await settle()
        },
    }
}

async function settle() {
    for (let i = 0; i < 10; i++) await Promise.resolve()
}

type Reply = "ok" | { status?: number; error: string } | "hang"

/** A fake update-progress endpoint answering from a script (then "ok"). */
function fakeServer(script: Reply[] = []) {
    const replies = [...script]
    const calls: PendingCompletionSave[] = []
    const successes: string[] = []
    const hanging: (() => void)[] = []
    return {
        calls,
        successes,
        /** Lets the hanging requests succeed. */
        release() {
            for (const resolve of hanging.splice(0)) resolve()
        },
        send: async (save: PendingCompletionSave) => {
            calls.push({ ...save })
            const reply = replies.shift() ?? "ok"
            if (reply === "hang") {
                await new Promise<void>(resolve => hanging.push(resolve))
                successes.push(save.key)
                return
            }
            if (reply !== "ok") throw Object.assign(new Error(reply.error), { error: reply.error, status: reply.status })
            successes.push(save.key)
        },
    }
}

function setup(options: {
    script?: Reply[]
    stored?: string
    online?: boolean
    profileId?: number | null
    alreadyWatched?: (save: PendingCompletionSave) => Promise<boolean>
} = {}) {
    const clock = fakeClock()
    const server = fakeServer(options.script)
    const state: { online: boolean; profileId: number | null; stored: string | null } = {
        online: options.online ?? true,
        profileId: "profileId" in options ? options.profileId ?? null : 1,
        stored: options.stored ?? null,
    }
    const outcomes: [string, CompletionSaveOutcome][] = []
    const deps: CompletionSaveDeps = {
        load: () => state.stored,
        persist: (json) => {
            state.stored = json
        },
        send: server.send,
        canSend: save => state.online && save.serverUrl === SERVER && save.profileId === state.profileId,
        alreadyWatched: options.alreadyWatched,
        now: clock.now,
        setTimer: clock.setTimer,
        clearTimer: clock.clearTimer,
    }
    const queue = createCompletionSaveQueue(deps)
    queue.subscribe((save, outcome) => outcomes.push([save.key, outcome]))
    return { clock, server, state, outcomes, queue, deps }
}

const SERVER = "http://192.0.2.10:43211"
const episode = (episodeNumber = 5, profileId: number | null = 1) => ({
    serverUrl: SERVER,
    profileId,
    mediaId: 21,
    malId: 7,
    episodeNumber,
    totalEpisodes: 12,
})

test("backoff delays: 2 s, 5 s, 15 s, 30 s, then every 60 s", () => {
    const table: [number, number][] = [[0, 2_000], [1, 2_000], [2, 5_000], [3, 15_000], [4, 30_000], [5, 60_000], [9, 60_000]]
    for (const [failures, delay] of table) assert.equal(completionRetryDelayMs(failures), delay, `after ${failures} failures`)
    assert.deepEqual([...COMPLETION_RETRY_DELAYS_MS], [2_000, 5_000, 15_000, 30_000, 60_000])
})

test("which server answers end the retries", () => {
    const table: [number | undefined, boolean][] = [
        [undefined, false], // network error, timeout
        [500, false],
        [502, false],
        [503, false],
        [401, false], // profile or password: may work once the profile is selected again
        [403, false],
        [429, false],
        [400, true],
        [404, true],
        [409, true],
        [422, true],
    ]
    for (const [status, permanent] of table) assert.equal(isPermanentCompletionFailure(status), permanent, `status ${status}`)
})

test("keys separate servers, profiles and episodes", () => {
    const keys = new Set([
        completionSaveKey(episode(5, 1)),
        completionSaveKey(episode(6, 1)),
        completionSaveKey(episode(5, 2)),
        completionSaveKey(episode(5, null)),
        completionSaveKey({ ...episode(5, 1), serverUrl: "http://192.0.2.11:43211" }),
    ])
    assert.equal(keys.size, 5)
})

test("a save that succeeds at once is sent once and leaves nothing queued", async () => {
    const { queue, server, outcomes, state, clock } = setup()
    const key = queue.save(episode())
    await settle()
    assert.equal(server.calls.length, 1)
    assert.deepEqual(outcomes, [[key, "saved"]])
    assert.equal(queue.isPending(key), false)
    assert.deepEqual(JSON.parse(state.stored!), [])
    assert.equal(clock.pendingTimers(), 0)
})

test("regression: a server error is retried with backoff until it succeeds", async () => {
    const { queue, server, outcomes, clock } = setup({ script: [{ status: 500, error: "boom" }, { error: "Request timed out after 20 seconds" }] })
    const key = queue.save(episode())
    await settle()
    assert.equal(server.calls.length, 1)
    assert.equal(queue.isPending(key), true, "not 'synced' after a failure")
    assert.deepEqual(outcomes, [])

    await clock.advance(1_999)
    assert.equal(server.calls.length, 1, "waits 2 s")
    await clock.advance(1)
    assert.equal(server.calls.length, 2)
    assert.deepEqual(outcomes, [])

    await clock.advance(4_999)
    assert.equal(server.calls.length, 2, "then 5 s")
    await clock.advance(1)
    assert.equal(server.calls.length, 3)
    assert.deepEqual(outcomes, [[key, "saved"]])
    assert.equal(queue.isPending(key), false)
    assert.equal(clock.pendingTimers(), 0)
    assert.deepEqual(server.successes, [key])
})

test("timed retries stop after the per-run budget; the save stays queued", async () => {
    const failures: Reply[] = Array.from({ length: 20 }, () => ({ status: 503, error: "down" }))
    const { queue, server, clock } = setup({ script: failures })
    const key = queue.save(episode())
    await clock.advance(60 * 60 * 1000)
    assert.equal(server.calls.length, 1 + COMPLETION_RETRIES_PER_RUN)
    assert.equal(clock.pendingTimers(), 0)
    assert.equal(queue.isPending(key), true)
})

test("leaving the episode sends a save waiting for its retry right away", async () => {
    const { queue, server, outcomes, clock } = setup({ script: [{ status: 500, error: "boom" }] })
    const key = queue.save(episode())
    await settle()
    assert.equal(clock.pendingTimers(), 1)

    await queue.flush("left the episode")
    assert.equal(server.calls.length, 2)
    assert.deepEqual(outcomes, [[key, "saved"]])
    assert.equal(clock.pendingTimers(), 0, "the backoff timer is cancelled")
    await clock.advance(120_000)
    assert.equal(server.calls.length, 2, "no retry after the success")
})

test("never more than one request in flight, so never two successes for an episode", async () => {
    const { queue, server, outcomes } = setup({ script: ["hang"] })
    const key = queue.save(episode())
    // Leaving, backgrounding and saving again while the first request is still running.
    const flushes = [queue.flush("left the episode"), queue.flush("app background")]
    queue.save(episode())
    await settle()
    assert.equal(server.calls.length, 1)
    server.release()
    await Promise.all(flushes)
    await settle()
    assert.deepEqual(server.successes, [key])
    assert.deepEqual(outcomes, [[key, "saved"]])
    await queue.flush("again")
    assert.equal(server.calls.length, 1)
})

test("saving the same episode twice while it waits for a retry keeps one entry", async () => {
    const { queue, server, clock, state } = setup({ script: [{ status: 500, error: "boom" }] })
    queue.save(episode())
    await settle()
    queue.save({ ...episode(), totalEpisodes: 13 })
    await settle()
    assert.equal(server.calls.length, 1, "waits for the backoff, no extra request")
    assert.equal(parseCompletionQueue(state.stored).length, 1)
    await clock.advance(2_000)
    assert.equal(server.calls.length, 2)
    assert.equal(server.calls[1].totalEpisodes, 13)
    assert.equal(server.successes.length, 1)
})

test("offline: nothing is sent and nothing is lost; reconnecting sends it", async () => {
    const { queue, server, outcomes, state, clock } = setup({ online: false })
    const key = queue.save(episode())
    await clock.advance(10 * 60_000)
    assert.equal(server.calls.length, 0)
    assert.equal(queue.isPending(key), true)

    state.online = true
    await queue.flush("reconnected")
    assert.equal(server.calls.length, 1)
    assert.deepEqual(outcomes, [[key, "saved"]])
})

test("a failure that goes offline before the retry waits for the next flush", async () => {
    const { queue, server, state, clock } = setup({ script: [{ error: "Network request failed" }] })
    const key = queue.save(episode())
    await settle()
    state.online = false
    await clock.advance(60_000)
    assert.equal(server.calls.length, 1)
    state.online = true
    await queue.flush("reconnected")
    assert.equal(server.calls.length, 2)
    assert.equal(queue.isPending(key), false)
})

test("app start: a save left by the previous run is sent once its profile is selected", async () => {
    // Run 1: the server fails, the app is closed.
    const first = setup({ script: [{ status: 500, error: "boom" }] })
    const key = first.queue.save(episode())
    await settle()
    assert.equal(first.queue.isPending(key), true)
    const stored = first.state.stored!

    // Run 2: started without a profile ("Who's watching?").
    const second = setup({ stored, profileId: null })
    await second.queue.flush("app start")
    assert.equal(second.server.calls.length, 0, "not sent as another profile")
    second.state.profileId = 1
    await second.queue.flush("profile selected")
    assert.equal(second.server.calls.length, 1)
    assert.equal(second.server.calls[0].attempts, 2, "the attempts carry over")
    assert.deepEqual(second.outcomes, [[key, "saved"]])
    assert.deepEqual(JSON.parse(second.state.stored!), [])
})

test("app start: a save the list already has (watched since) is dropped, not sent", async () => {
    const stored = JSON.stringify([{ ...episode(), createdAt: 1_000_000, attempts: 1 }])
    const checked: number[] = []
    const { queue, server, outcomes } = setup({
        stored,
        alreadyWatched: async (save) => {
            checked.push(save.episodeNumber)
            return true
        },
    })
    await queue.flush("app start")
    assert.deepEqual(checked, [5])
    assert.equal(server.calls.length, 0)
    assert.deepEqual(outcomes, [[completionSaveKey(episode()), "already-watched"]])
})

test("the already-watched check is only for saves from an earlier run", async () => {
    let checks = 0
    const { queue, server } = setup({
        alreadyWatched: async () => {
            checks++
            return true
        },
    })
    queue.save(episode())
    await settle()
    assert.equal(checks, 0)
    assert.equal(server.calls.length, 1)
})

test("regression: a rewatch of an earlier episode never moves the list progress back", async () => {
    // The list is at 9; the user rewatches episode 5 and reaches the credits.
    const listProgress = 9
    const { queue, server, outcomes } = setup({
        alreadyWatched: async save => listHasEpisode(listProgress, save.episodeNumber),
    })
    const key = queue.save({ ...episode(5), auto: true })
    await settle()
    assert.equal(server.calls.length, 0)
    assert.deepEqual(outcomes, [[key, "already-watched"]])
    assert.equal(queue.isPending(key), false)
})

test("an automatic save is checked again before every retry (the list moved ahead meanwhile)", async () => {
    let listProgress = 4
    const { queue, server, outcomes, clock } = setup({
        script: [{ status: 503, error: "busy" }],
        alreadyWatched: async save => listHasEpisode(listProgress, save.episodeNumber),
    })
    const key = queue.save({ ...episode(5), auto: true })
    await settle()
    assert.equal(server.calls.length, 1)
    // Watched further on another device before the retry.
    listProgress = 7
    await clock.advance(COMPLETION_RETRY_DELAYS_MS[0])
    assert.equal(server.calls.length, 1)
    assert.deepEqual(outcomes, [[key, "already-watched"]])
})

test("an automatic save is never sent blind: a failed list check is retried", async () => {
    let listUp = false
    const { queue, server, outcomes, clock } = setup({
        alreadyWatched: async (save) => {
            if (!listUp) throw Object.assign(new Error("timeout"), { error: "timeout" })
            return listHasEpisode(4, save.episodeNumber)
        },
    })
    const key = queue.save({ ...episode(5), auto: true })
    await settle()
    assert.equal(server.calls.length, 0)
    assert.equal(queue.isPending(key), true)
    listUp = true
    await clock.advance(COMPLETION_RETRY_DELAYS_MS[0])
    assert.equal(server.calls.length, 1)
    assert.deepEqual(outcomes, [[key, "saved"]])
})

test("regression: a refused list check (4xx) retries the automatic save instead of dropping it", async () => {
    let refuse = true
    const { queue, server, outcomes, clock } = setup({
        alreadyWatched: async () => {
            if (refuse) throw Object.assign(new Error("not found"), { error: "not found", status: 404 })
            return false
        },
    })
    const key = queue.save({ ...episode(5), auto: true })
    await settle()
    assert.equal(server.calls.length, 0)
    assert.equal(queue.isPending(key), true)
    assert.deepEqual(outcomes, [])
    refuse = false
    await clock.advance(COMPLETION_RETRY_DELAYS_MS[0])
    assert.deepEqual(outcomes, [[key, "saved"]])
})

test("the user's own mark is sent without the list check, even over a queued automatic save", async () => {
    let checks = 0
    const { queue, server, clock, state } = setup({
        script: [{ status: 503, error: "busy" }],
        alreadyWatched: async () => {
            checks++
            return false
        },
    })
    const key = queue.save({ ...episode(5), auto: true })
    await settle()
    assert.equal(checks, 1)
    // "Mark as watched and continue" while the automatic save waits for its retry.
    queue.save(episode(5))
    assert.equal((JSON.parse(state.stored!) as { auto?: boolean }[])[0].auto, false)
    await clock.advance(COMPLETION_RETRY_DELAYS_MS[0])
    assert.equal(checks, 1)
    assert.equal(server.calls.length, 2)
    assert.equal(queue.isPending(key), false)
})

test("regression: a save stored by an older version (no flag) counts as automatic: never sent blind", async () => {
    const stored = JSON.stringify([{ ...episode(), createdAt: 1_000_000, attempts: 1 }])
    assert.equal(parseCompletionQueue(stored)[0].auto, true)
    const { queue, server } = setup({
        stored,
        alreadyWatched: async () => {
            throw Object.assign(new Error("timeout"), { error: "timeout" })
        },
    })
    await queue.flush("app start")
    assert.equal(server.calls.length, 0)
    assert.equal(queue.isPending(completionSaveKey(episode())), true)
})

test("the automatic flag survives a restart, so the next run checks the list too", async () => {
    const stored = JSON.stringify([{ ...episode(), auto: true, createdAt: 1_000_000, attempts: 1 }])
    assert.equal(parseCompletionQueue(stored)[0].auto, true)
    // A broken flag makes the entry invalid rather than an unchecked save.
    assert.equal(parseCompletionQueue(JSON.stringify([{ ...episode(), auto: "yes", createdAt: 1, attempts: 0 }])).length, 0)
})

test("the list has the episode at or past its number", () => {
    assert.equal(listHasEpisode(9, 5), true)
    assert.equal(listHasEpisode(5, 5), true)
    assert.equal(listHasEpisode(4, 5), false)
    assert.equal(listHasEpisode(null, 1), false)
    assert.equal(listHasEpisode(undefined, 1), false)
})

test("a refused request (400/404) is given up; so is one past the attempt cap or too old", async () => {
    const refused = setup({ script: [{ status: 404, error: "media not found" }] })
    const key = refused.queue.save(episode())
    await settle()
    assert.deepEqual(refused.outcomes, [[key, "dropped"]])
    assert.equal(refused.clock.pendingTimers(), 0)

    const capped = setup({ script: [{ status: 500, error: "boom" }], stored: JSON.stringify([{ ...episode(), createdAt: 1_000_000, attempts: COMPLETION_MAX_ATTEMPTS - 1 }]) })
    await capped.queue.flush("app start")
    assert.deepEqual(capped.outcomes, [[key, "dropped"]])

    const old = setup({ stored: JSON.stringify([{ ...episode(), createdAt: 1_000_000 - COMPLETION_MAX_AGE_MS - 1, attempts: 1 }]) })
    await old.queue.flush("app start")
    assert.equal(old.server.calls.length, 0)
    assert.deepEqual(JSON.parse(old.state.stored!), [])
})

test("a broken or foreign stored queue is ignored", () => {
    const table: [string | null, number][] = [
        [null, 0],
        ["", 0],
        ["not json", 0],
        ["{}", 0],
        [JSON.stringify([{ mediaId: "x" }]), 0],
        [JSON.stringify([{ ...episode(), createdAt: 1, attempts: 0 }, { ...episode(0), createdAt: 1, attempts: 0 }]), 1],
    ]
    for (const [json, count] of table) assert.equal(parseCompletionQueue(json).length, count, String(json))
})

test("cancel (marked unwatched): a queued retry is dropped and never sent again", async () => {
    const { clock, server, queue, outcomes, state } = setup({ script: [{ status: 503, error: "busy" }] })
    const key = queue.save(episode())
    await clock.advance(0)
    assert.equal(server.calls.length, 1)
    assert.equal(clock.pendingTimers(), 1, "a retry is waiting")
    await queue.cancel(key)
    assert.equal(queue.isPending(key), false)
    assert.equal(clock.pendingTimers(), 0)
    assert.deepEqual(JSON.parse(state.stored ?? "[]"), [], "not persisted for the next start")
    await clock.advance(120_000)
    await queue.flush("left the episode")
    assert.equal(server.calls.length, 1, "no request after the cancel")
    assert.deepEqual(outcomes, [], "nothing reported as saved")
})

test("cancel waits for a request already out, then it is neither retried nor reported", async () => {
    const { clock, server, queue, outcomes } = setup({ script: ["hang"] })
    const key = queue.save(episode())
    await clock.advance(0)
    let done = false
    const cancelling = queue.cancel(key).then(() => {
        done = true
    })
    await settle()
    assert.equal(done, false, "the unmark waits: N - 1 must reach the server after N")
    server.release()
    await cancelling
    assert.equal(done, true)
    assert.deepEqual(outcomes, [])
    await clock.advance(120_000)
    assert.equal(server.calls.length, 1)
})

test("cancel of a failing request out: no retry is scheduled", async () => {
    let fail: (() => void) | null = null
    const { clock, deps } = setup()
    const local = createCompletionSaveQueue({
        ...deps,
        send: () => new Promise<void>((_, reject) => {
            fail = () => reject(Object.assign(new Error("busy"), { error: "busy", status: 503 }))
        }),
    })
    const key = local.save(episode())
    await settle()
    const cancelling = local.cancel(key)
    fail!()
    await cancelling
    assert.equal(clock.pendingTimers(), 0)
    assert.equal(local.isPending(key), false)
})
