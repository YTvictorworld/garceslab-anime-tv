/**
 * Counts how many times each tab's screen mounted, for the debug log (refactor plan §5.5: "0
 * unmounts when switching tabs"). A tab that stays mounted logs "mount 1" once; a higher number
 * means it was destroyed and built again.
 */
export function createTabMountCounter() {
    const mounts = new Map<string, number>()
    return {
        mounted(tab: string): number {
            const count = (mounts.get(tab) ?? 0) + 1
            mounts.set(tab, count)
            return count
        },
        count(tab: string): number {
            return mounts.get(tab) ?? 0
        },
    }
}
