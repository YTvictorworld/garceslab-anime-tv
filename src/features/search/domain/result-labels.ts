/**
 * The label under each search result that is in the profile's lists
 * ("Watching · Ep 53"): resultId -> label, only for the results that have one.
 * Titles not in the lists are still results, just without a label.
 */
export function resultLabels(results: ReadonlyArray<{ id: number }>, labelFor: (mediaId: number) => string | undefined): ReadonlyMap<number, string> {
    const labels = new Map<number, string>()
    for (const result of results) {
        const label = labelFor(result.id)
        if (label) labels.set(result.id, label)
    }
    return labels
}
