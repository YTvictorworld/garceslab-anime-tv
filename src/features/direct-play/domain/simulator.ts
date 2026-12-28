/**
 * Garceslab Anime: the LG webOS TV Simulator (Electron, Chromium 120), used to
 * try the app on a computer. Unlike a TV it can't open an MKV in <video> and
 * has no native HLS; its Media Source Extensions play H.264 (and HEVC with the
 * launch flags), not AC-3/E-AC-3. So in the simulator, with a server that
 * converts (#376), debrid streams never play the link directly: they start
 * through the server with a declared browser profile, the server repackages
 * or converts them to HLS, and the web player plays that with hls.js (it uses
 * hls.js when the browser has no native HLS). Never active on a real TV.
 * Plain TypeScript, unit tested in tests/server-conversion.test.ts.
 */

/** The simulator says so in its user agent, in some versions (a real webOS TV never does). */
export function isWebOSSimulator(userAgent: string | null | undefined): boolean {
    return /webos[-_ ]?simulator/i.test(userAgent ?? "")
}

/**
 * The simulator, from what the app can read: its device info (`PalmSystem.deviceInfo` or
 * `webOSSystem.deviceInfo`, a JSON string) names a simulator model ("WEBOS26_SIMULATOR"), and
 * some versions say it in the user agent. Recent simulators give the app a real TV's user agent,
 * so the device info is the reliable signal.
 */
export function isWebOSSimulatorDevice(signals: { userAgent?: string | null; deviceInfo?: unknown }): boolean {
    if (isWebOSSimulator(signals.userAgent)) return true
    let info: unknown = signals.deviceInfo
    if (typeof info === "string") {
        try {
            info = JSON.parse(info)
        } catch {
            return false
        }
    }
    const model = (info as { modelName?: unknown } | null | undefined)?.modelName
    return typeof model === "string" && /simulator/i.test(model)
}

/**
 * What the simulator plays as it is, declared to the server (#376: `preset: "browser"`, whose
 * names the server keeps). No MKV container (Chromium's <video> can't open it), HLS through
 * hls.js (`mse`), H.264 up to High 8-bit, AAC, Opus and FLAC in stereo, one audio track at a
 * time. HEVC is left out: the server copies HEVC into its HLS segments only for the TV's preset,
 * so a browser gets it converted to H.264 anyway.
 */
export function simulatorClientProfile() {
    return {
        preset: "browser",
        model: "webOS TV Simulator",
        containers: ["mp4", "hls-ts"],
        video: [{ codec: "h264", maxBitDepth: 8, profiles: ["baseline", "main", "high"] }],
        audio: [
            { codec: "aac", maxChannels: 6 },
            { codec: "opus", maxChannels: 2 },
            { codec: "flac", maxChannels: 2 },
            { codec: "mp3", maxChannels: 2 },
        ],
        subtitles: { text: true, ass: true, image: true },
        maxHeight: 1080,
        hls: "mse",
        selectsAudioTrack: false,
    }
}

/**
 * The playback type a debrid start asks for: in the simulator with a converting server, the
 * server's decision instead of the link (the simulator can't play the link's MKV).
 */
export function simulatorStartPlayback<T extends string>(playbackType: T, opts: { simulator: boolean; serverConverts: boolean }): T | "browser" {
    return opts.simulator && opts.serverConverts && playbackType === "externalPlayerLink" ? "browser" : playbackType
}
