import assert from "node:assert/strict"
import test from "node:test"
import type { ExtractAtomValue } from "jotai"
import type { websocketConnectionStateAtom, websocketLastCloseAtom, websocketTransportAtom } from "../src/api/components/websocket-provider.tsx"
import type { LiveConnectionClose, LiveConnectionState, LiveConnectionTransport } from "../src/features/settings/application/ports.ts"

// The Settings screen's own copies of the live connection's state (application/ports.ts) must fit
// the app's atoms both ways, so the port hands their values over as they are. `npm run typecheck`
// checks these assignments.
type AtomState = ExtractAtomValue<typeof websocketConnectionStateAtom>
type AtomClose = ExtractAtomValue<typeof websocketLastCloseAtom>
type AtomTransport = ExtractAtomValue<typeof websocketTransportAtom>
const stateIn = (state: AtomState): LiveConnectionState => state
const stateOut = (state: LiveConnectionState): AtomState => state
const closeIn = (close: AtomClose): LiveConnectionClose | null => close
const closeOut = (close: LiveConnectionClose | null): AtomClose => close
const transportIn = (transport: AtomTransport): LiveConnectionTransport | null => transport
const transportOut = (transport: LiveConnectionTransport | null): AtomTransport => transport

test("the Settings screen's live connection types fit the app's atoms both ways", () => {
    assert.equal(stateOut(stateIn("connected")), "connected")
    assert.deepEqual(closeOut(closeIn({ code: 1006, reason: "" })), { code: 1006, reason: "" })
    assert.equal(transportOut(transportIn("relay")), "relay")
})
