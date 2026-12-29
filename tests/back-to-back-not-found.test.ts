import assert from "node:assert/strict"
import { readFileSync } from "node:fs"
import test from "node:test"
import { createEpisodeNotFoundCard, EPISODE_NOT_FOUND_TEXT, episodeNotFoundFailure } from "../src/features/stream-start/domain/episode-not-found.ts"
import { createStreamStartRegistry, failureEventApplies } from "../src/features/stream-start/domain/stream-start.ts"
import { STREAM_START_STEP_LABELS } from "../src/features/stream-start/domain/stream-start-steps.ts"
import { ownsPreparing, startOutcome, startStatusLabel } from "../src/features/stream-start/domain/tv-continue-start.ts"

/**
 * The GA Test report on e2d1c84: two episodes of a show with no releases started back to back
 * (JoJo SBR 2nd & 3rd STAGE). On the second press an error showed at once, before any search,
 * and the card followed. The episode card's watcher (TVStreamStartWatch) presses the episode
 * from an effect and decides the outcome in the next effect of the same flush, reading the
 * start error from its render: that copy was still the first episode's failure (the press had
 * just cleared the atom), so the new start "failed" at once with the old message. A server
 * failure event (no start id) of the earlier start, arriving while the new start still ran the
 * TV's own release check, could also fail it and open the card.
 *
 * This renders the same pattern with react-dom's real scheduler, jotai's store and the real
 * rules: the start registry, the card, the failure check and the outcome rule.
 */

const g = globalThis as Record<string, unknown>
g.window ??= globalThis
g.document ??= { activeElement: null }
g.HTMLIFrameElement ??= class {}
g.dispatchEvent ??= () => true
const newContainer = () => ({
    nodeType: 1, nodeName: "DIV", tagName: "DIV", textContent: "",
    ownerDocument: { nodeType: 9, defaultView: globalThis, addEventListener() {}, removeEventListener() {} },
    addEventListener() {}, removeEventListener() {}, appendChild() {}, removeChild() {}, insertBefore() {},
})

const React = (await import("react")).default
// @ts-expect-error: react-dom has no type declarations in this project
const { createRoot } = await import("react-dom/client")
const { atom, createStore, Provider, useAtomValue, useStore } = await import("jotai")

const wait = (ms: number) => new Promise(resolve => setTimeout(resolve, ms))
const NOT_FOUND_500 = { status: 500, error: "debridstream: Failed to start stream: no torrents found with any resolution" }
const NOT_FOUND_EVENT = { status: "failed", torrentName: "-", message: "Failed to select best torrent, no torrents found with any resolution" }

type Mode = { errorRead: "render-copy" | "live"; guardEvents: boolean }

async function backToBack(mode: Mode) {
    const store = createStore()
    const errorAtom = atom<string | null>(null)
    const preparingAtom = atom(false)
    const starts = createStreamStartRegistry()
    const card = createEpisodeNotFoundCard()
    const timeline: string[] = []
    let cardOpens = 0
    card.subscribe(() => {
        if (card.state().open) {
            cardOpens++
            timeline.push(`card opens (${cardOpens})`)
        }
    })

    // The server's "the stream failed" event, as session.ts handles it.
    const failureEvent = (payload: unknown) => {
        if (mode.guardEvents && !failureEventApplies(starts)) return
        store.set(errorAtom, episodeNotFoundFailure(payload, true, starts.current(), card) ?? "The debrid stream failed")
        store.set(preparingAtom, false)
        starts.end()
    }

    // The controller's auto-selected start: the TV's release check (4 empty searches), then the
    // debrid start request, which fails after a moment with the event and then the 500.
    // The second episode's release check ends only after the late event below was delivered, so
    // the order doesn't depend on timers on a loaded machine.
    let lateEventDelivered!: () => void
    const searchesOfSecond = new Promise<void>(done => { lateEventDelivered = done })
    const pressEpisode = (episode: number) => {
        card.forgetStart()
        store.set(errorAtom, null)
        const startId = starts.begin()
        store.set(preparingAtom, true)
        void (async () => {
            for (let search = 0; search < 4; search++) await wait(4)
            if (episode === 2) await searchesOfSecond
            if (!starts.isCurrent(startId)) return
            card.prepareRetry(() => pressEpisode(episode), startId)
            starts.markRequestSent(startId)
            timeline.push(`episode ${episode}: start request sent`)
            await wait(4)
            failureEvent(NOT_FOUND_EVENT)
            // The HTTP answer: dropped unless it is the start in flight (#120)... which the event just ended,
            // so as in the app it opens the card only when it is first.
            if (starts.isCurrent(startId)) {
                store.set(errorAtom, episodeNotFoundFailure(NOT_FOUND_500, true, startId, card))
                starts.end()
            }
        })()
    }

    // TVStreamStartWatch: the same effects in the same order.
    function Watch({ episode, onResult }: { episode: number; onResult: (r: string) => void }) {
        const jotai = useStore()
        const renderedError = useAtomValue(errorAtom)
        const preparingNow = useAtomValue(preparingAtom)
        const pressedAt = React.useRef<number | null>(null)
        const issuedBefore = React.useRef<number | null>(null)
        const sawPreparing = React.useRef(false)
        const done = React.useRef(false)
        // The watcher's clock (every second in the app), which also re-runs the outcome.
        const [now, setNow] = React.useState(() => Date.now())
        React.useEffect(() => {
            const timer = setInterval(() => setNow(Date.now()), 5)
            return () => clearInterval(timer)
        }, [])
        const preparing = issuedBefore.current !== null
            && ownsPreparing({ preparing: preparingNow, currentStartId: starts.current(), issuedBeforePress: issuedBefore.current })
        if (preparing) sawPreparing.current = true
        React.useEffect(() => {
            jotai.set(errorAtom, null)
        }, [jotai])
        React.useEffect(() => {
            if (pressedAt.current !== null) return
            issuedBefore.current = starts.lastIssued()
            pressedAt.current = Date.now()
            pressEpisode(episode)
        }, [episode])
        React.useEffect(() => {
            if (pressedAt.current === null || done.current) return
            const outcome = startOutcome({
                now,
                pressedAt: pressedAt.current,
                lastProgressAt: pressedAt.current,
                preparing,
                sawPreparing: sawPreparing.current,
                playerOpen: false,
                pickerOpen: false,
                error: mode.errorRead === "live" ? jotai.get(errorAtom) : renderedError,
                blocked: null,
            })
            if (outcome.kind === "wait") return
            done.current = true
            onResult(outcome.kind === "failed" ? outcome.message : outcome.kind)
        }, [jotai, now, preparing, renderedError])
        return null
    }

    const root = createRoot(newContainer() as never)
    const run = (episode: number) => new Promise<string>((resolve) => {
        root.render(React.createElement(Provider, { store }, React.createElement(Watch, {
            key: episode,
            episode,
            onResult: (result: string) => {
                timeline.push(`episode ${episode} card: ${result}`)
                resolve(result)
            },
        })))
    })

    const first = await run(1)
    await wait(20)
    card.close() // OK
    const opensBefore = cardOpens
    const second = run(2)
    // The first episode's failure event arrives again, late, while the second still checks releases:
    // once the second press has begun its start (its effect runs after the render; on a loaded
    // machine that took longer than a fixed 2 ms, and the event then came before the press).
    while (starts.lastIssued() < 2) await wait(1)
    failureEvent(NOT_FOUND_EVENT)
    lateEventDelivered()
    const secondResult = await second
    await wait(20)
    root.unmount()
    return { first, second: secondResult, timeline, opensForSecond: cardOpens - opensBefore }
}

test("reproduction: the second press failed at once with the first episode's message", async () => {
    const { second, timeline } = await backToBack({ errorRead: "render-copy", guardEvents: false })
    assert.equal(second, EPISODE_NOT_FOUND_TEXT.short)
    // Its card said "Couldn't find this episode" before the second start asked the server anything.
    const failedAt = timeline.indexOf(`episode 2 card: ${EPISODE_NOT_FOUND_TEXT.short}`)
    const sentAt = timeline.indexOf("episode 2: start request sent")
    assert.ok(failedAt >= 0 && (sentAt === -1 || failedAt < sentAt), timeline.join(" | "))
})

test("reproduction: an earlier start's late failure event failed the new start during its release check", async () => {
    const { timeline } = await backToBack({ errorRead: "live", guardEvents: false })
    const failedAt = timeline.findIndex(line => line.startsWith("episode 2 card:"))
    const sentAt = timeline.indexOf("episode 2: start request sent")
    assert.ok(failedAt >= 0 && (sentAt === -1 || failedAt < sentAt), timeline.join(" | "))
})

test("two episodes without releases back to back: the second shows no error until its own failure, then one card", async () => {
    const { first, second, timeline, opensForSecond } = await backToBack({ errorRead: "live", guardEvents: true })
    assert.equal(first, EPISODE_NOT_FOUND_TEXT.short)
    assert.equal(second, EPISODE_NOT_FOUND_TEXT.short)
    const sentAt = timeline.indexOf("episode 2: start request sent")
    const failedAt = timeline.indexOf(`episode 2 card: ${EPISODE_NOT_FOUND_TEXT.short}`)
    assert.ok(sentAt >= 0 && failedAt > sentAt, timeline.join(" | "))
    // Exactly one card for the second episode, opened after its own request failed.
    assert.equal(opensForSecond, 1, timeline.join(" | "))
    assert.ok(timeline.lastIndexOf("card opens (2)") > sentAt, timeline.join(" | "))
    assert.equal(timeline.filter(line => line.startsWith("card opens")).length, 2)
})

test("a server failure event before the new start's request is an earlier start's", () => {
    const starts = createStreamStartRegistry()
    assert.equal(failureEventApplies(starts), true, "no start in flight: applied as before")
    const id = starts.begin()
    assert.equal(failureEventApplies(starts), false, "the TV's release check is still running")
    starts.markRequestSent(id)
    assert.equal(failureEventApplies(starts), true)
    starts.begin()
    assert.equal(failureEventApplies(starts), false, "the next start hasn't asked yet")
})

test("a new start forgets the earlier start's card retry and its right to open the card", () => {
    const card = createEpisodeNotFoundCard()
    const ran: string[] = []
    card.prepareRetry(() => ran.push("episode 1"), 1)
    card.forgetStart()
    assert.equal(card.show(undefined, 1), false, "episode 1's late failure")
    assert.equal(card.show(), true)
    card.tryAgain()
    assert.deepEqual(ran, [], "no retry of the earlier episode")
})

test("while the TV checks the releases, the episode card says the start is searching", () => {
    assert.equal(startStatusLabel({ startInFlight: true, sessionMessage: STREAM_START_STEP_LABELS.searching }), "Searching for a release...")
})

test("the app's watcher and controller do what the fixed pattern does", () => {
    const watcher = readFileSync(new URL("../src/features/stream-start/presentation/tv-continue-stream-starter.tsx", import.meta.url), "utf8")
    assert.match(watcher, /error: store\.get\(streamStartErrorAtom\)/)
    const controller = readFileSync(new URL("../src/features/stream-start/presentation/hooks/use-torrent-stream-controller.ts", import.meta.url), "utf8")
    assert.match(controller, /episodeNotFoundCard\.forgetStart\(\)\s*\n\s*setStreamStartError\(null\)\s*\n\s*const id = streamStarts\.begin\(\)/)
    assert.equal(controller.match(/streamStarts\.markRequestSent\(startId\)/g)?.length, 2)
    const session = readFileSync(new URL("../src/features/player/infrastructure/session.ts", import.meta.url), "utf8")
    // The failure event, the abort, and (server >= 1.3.0) the quiet "stopped" all apply only to the start that asked.
    assert.equal(session.match(/if \(!failureEventApplies\(streamStarts\)\)/g)?.length, 3)
})
