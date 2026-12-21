import assert from "node:assert/strict"
import test from "node:test"
import {
    canRetryServerError,
    isQuietStartError,
    readStructuredErrorFields,
    serverErrorCode,
    serverErrorDetails,
    serverErrorRetryable,
    serverErrorText,
    withoutProviderNames,
} from "../src/shared/utils/server-errors.ts"
import { recordStartFailure, shouldRetryAfterStartFailure, takeStartFailure } from "../src/features/stream-start/domain/stream-start.ts"

test("reads errorCode, retryable and details from an error answer", () => {
    const body = { error: "…", errorCode: "FILE_LIST_PENDING", retryable: true, details: { canStartWithoutFile: true } }
    assert.deepEqual(readStructuredErrorFields(body), { errorCode: "FILE_LIST_PENDING", retryable: true, details: { canStartWithoutFile: true } })
    // An older answer: only the text.
    assert.deepEqual(readStructuredErrorFields({ error: "LANES_FULL: All 3 viewing slots are in use" }), {})
    // Malformed fields are left out.
    assert.deepEqual(readStructuredErrorFields({ errorCode: 3, retryable: "no", details: [1] }), {})
    assert.deepEqual(readStructuredErrorFields(null), {})
})

test("the code comes from the field, else from the text's prefix", () => {
    assert.equal(serverErrorCode({ error: "Some text", errorCode: "DEBRID_ERROR" }), "DEBRID_ERROR")
    assert.equal(serverErrorCode({ error: "STREAM_START_SUPERSEDED: a newer start on this device replaced this one" }), "STREAM_START_SUPERSEDED")
    assert.equal(serverErrorCode(new Error("STREAM_START_SESSION_ENDED: this device's viewing session ended")), "STREAM_START_SESSION_ENDED")
    // Both: the field wins.
    assert.equal(serverErrorCode({ error: "LANES_FULL: x", errorCode: "PLAYBACK_BUSY" }), "PLAYBACK_BUSY")
    assert.equal(serverErrorCode({ error: "No torrents found" }), "")
    assert.equal(serverErrorCode(undefined), "")
})

test("retryable: false stops retries; a server that didn't say still allows them", () => {
    assert.equal(serverErrorRetryable({ retryable: false }), false)
    assert.equal(canRetryServerError({ retryable: false }), false)
    assert.equal(canRetryServerError({ retryable: true }), true)
    assert.equal(serverErrorRetryable({ error: "old" }), undefined)
    assert.equal(canRetryServerError({ error: "old" }), true)
    assert.deepEqual(serverErrorDetails({ details: { canStartWithoutFile: false } }), { canStartWithoutFile: false })
    assert.deepEqual(serverErrorDetails({}), {})
})

test("a superseded or ended start is quiet; other errors are not", () => {
    assert.equal(isQuietStartError({ error: "STREAM_START_SUPERSEDED: a newer start on this device replaced this one" }), true)
    assert.equal(isQuietStartError({ error: "STREAM_START_SESSION_ENDED: this device's viewing session ended before the start finished" }), true)
    assert.equal(isQuietStartError({ error: "x", errorCode: "STREAM_START_SUPERSEDED" }), true)
    assert.equal(isQuietStartError({ error: "LANES_FULL: All 3 viewing slots are in use" }), false)
    assert.equal(isQuietStartError(null), false)
})

test("the viewer never sees the debrid service's name", () => {
    assert.equal(withoutProviderNames("TorBox failed to add the torrent"), "The debrid service failed to add the torrent")
    assert.equal(withoutProviderNames("Downloading in torbox… 45%"), "Downloading in the debrid service… 45%")
    assert.equal(withoutProviderNames("Real-Debrid, AllDebrid and Premiumize are down"), "The debrid service, the debrid service and the debrid service are down")
    assert.equal(withoutProviderNames("Nothing to hide"), "Nothing to hide")
    assert.equal(serverErrorText({ error: "DEBRID_ERROR: TorBox is down" }, "fallback"), "The debrid service is down")
    assert.equal(serverErrorText({ error: "" }, "The server couldn't start the stream"), "The server couldn't start the stream")
})

test("a failed start the server refused for good isn't tried again another way", () => {
    recordStartFailure(false, 1_000)
    assert.equal(shouldRetryAfterStartFailure(takeStartFailure(30_000, 2_000)), false)
    // Consumed: the next failure decides on its own.
    assert.equal(takeStartFailure(30_000, 2_000), null)
    recordStartFailure(undefined, 1_000)
    assert.equal(shouldRetryAfterStartFailure(takeStartFailure(30_000, 2_000)), true)
    // An old failure belongs to another start.
    recordStartFailure(false, 1_000)
    assert.equal(shouldRetryAfterStartFailure(takeStartFailure(30_000, 60_000)), true)
    assert.equal(shouldRetryAfterStartFailure(null), true)
})
