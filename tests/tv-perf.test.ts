import assert from "node:assert/strict"
import { spawnSync } from "node:child_process"
import test from "node:test"

// tools/tv-perf.sh (refactor plan §5.5, T-13 a) reads /proc on a TV; these tests never touch a
// TV: they parse a saved snapshot and run the TV's command on this computer.
const script = new URL("../tools/tv-perf.sh", import.meta.url).pathname
const fixture = new URL("./fixtures/tv-perf/snapshot.txt", import.meta.url).pathname

function run(...args: string[]) {
    return spawnSync("bash", [script, ...args], { encoding: "utf8" })
}

const rows = (stdout: string) => stdout.trim().split("\n").map(line => line.split("\t"))

test("tv-perf: the app's renderer, its RSS and its CPU over the window, and the TV's memory", () => {
    const result = run("--parse", fixture, "--label", "home-rest")
    assert.equal(result.status, 0, result.stderr)
    const [header, ...lines] = rows(result.stdout)
    assert.deepEqual(header, ["label", "pid", "rss_kb", "cpu_percent", "app_match", "mem_free_kb", "mem_available_kb", "swap_used_kb"])
    // Only the GA Test app's renderer: (160 - 100) of (1300 - 1000) jiffies = 20 % of all CPUs.
    // The other app's renderer is left out; the comm "(WebAppMgr Rend)" has a space in it.
    assert.deepEqual(lines, [["home-rest", "1234", "180000", "20.0", "yes", "240000", "290000", "512000"]])
})

test("tv-perf: when no renderer names the app, every renderer is shown, largest first", () => {
    const result = run("--parse", fixture, "--app-id", "app.not.there")
    assert.equal(result.status, 0, result.stderr)
    const lines = rows(result.stdout).slice(1)
    assert.deepEqual(lines.map(line => [line[1], line[2], line[3], line[4]]), [["1234", "180000", "20.0", "no"], ["1300", "91000", "1.0", "no"]])
})

test("tv-perf: the TV's command is valid sh, waits --seconds, and runs here end to end", () => {
    const remote = run("--print-remote", "--seconds", "1")
    assert.equal(remote.status, 0)
    assert.match(remote.stdout, /^sleep 1$/m)
    assert.match(remote.stdout, /--type=renderer/)
    assert.equal(spawnSync("sh", ["-n"], { input: remote.stdout }).status, 0)
    const local = run("--local", "--seconds", "1", "--label", "here")
    assert.equal(local.status, 0, local.stderr)
    const lines = rows(local.stdout).slice(1)
    assert.ok(lines.length >= 1)
    for (const line of lines) {
        assert.equal(line[0], "here")
        assert.match(line[5], /^\d+$/, "free memory read from /proc/meminfo")
    }
})

test("tv-perf: refuses to guess a TV, and checks its options", () => {
    assert.equal(run("--seconds", "1").status, 2)
    assert.equal(run("--seconds", "x", "--parse", fixture).status, 2)
    assert.equal(run("--nope").status, 2)
})
