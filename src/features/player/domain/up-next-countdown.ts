/**
 * The "Up next" countdown's timer (TV #94). It ticks once a second on its own, whatever the
 * player screen does: before, the tick was an effect that depended on the player's "play next"
 * function, which is new on every render, and the player renders several times a second while
 * the video plays, so the 1-second timeout was cleared before it fired and the card stayed at
 * "15 seconds" for good. Here re-renders only swap the function `onDone` calls.
 *
 * Kept free of React so it can be unit tested (tests/up-next-countdown.test.ts).
 */

export type CountdownState = { remaining: number; total: number }

export type CountdownTimers = {
    setTimeout: (callback: () => void, ms: number) => unknown
    clearTimeout: (handle: unknown) => void
}

export type UpNextCountdown = {
    /** Starts counting down from `total` seconds; a countdown already running keeps going. */
    start: (total: number) => void
    /** Stops (cancelled, another episode, the card went away) without calling `onDone`. */
    stop: () => void
    state: () => CountdownState | null
    /** What runs when the countdown reaches 0: the latest function wins. */
    setOnDone: (onDone: () => void) => void
    /** Hears every change of the state (start, each tick, stop, done). */
    setOnChange: (onChange: (state: CountdownState | null) => void) => void
}

const defaultTimers: CountdownTimers = {
    setTimeout: (callback, ms) => setTimeout(callback, ms),
    clearTimeout: handle => clearTimeout(handle as ReturnType<typeof setTimeout>),
}

export function createUpNextCountdown(timers: CountdownTimers = defaultTimers): UpNextCountdown {
    let state: CountdownState | null = null
    let handle: unknown = null
    let onDone: () => void = () => {}
    let onChange: (state: CountdownState | null) => void = () => {}

    const set = (next: CountdownState | null) => {
        state = next
        onChange(state)
    }
    const clear = () => {
        if (handle !== null) timers.clearTimeout(handle)
        handle = null
    }
    const schedule = () => {
        handle = timers.setTimeout(() => {
            handle = null
            if (!state) return
            const remaining = state.remaining - 1
            if (remaining <= 0) {
                set(null)
                onDone()
                return
            }
            set({ ...state, remaining })
            schedule()
        }, 1000)
    }

    return {
        start: (total) => {
            if (state) return
            if (total <= 0) {
                onDone()
                return
            }
            set({ remaining: total, total })
            schedule()
        },
        stop: () => {
            clear()
            if (state) set(null)
        },
        state: () => state,
        setOnDone: (next) => {
            onDone = next
        },
        setOnChange: (next) => {
            onChange = next
        },
    }
}
