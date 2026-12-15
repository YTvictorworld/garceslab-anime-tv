import type { FranchiseRelations } from "../domain/franchise.ts"

/**
 * What the seasons row needs from outside the feature, as plain values and
 * functions (no React Query). src/composition/providers/seasons-provider.tsx
 * puts the app's implementation in the feature's context (ports-context.ts);
 * a test puts a fake one.
 */
export type SeasonsPorts = {
    /** The server asked. Nothing is asked while it is empty. */
    serverUrl: string | null | undefined
    /**
     * One entry's relations, slimmed to what the row keeps
     * (GET /api/v1/anilist/media-details/{id}); an entry without any answers
     * `{ id, edges: [] }`. A failed request rejects.
     */
    fetchRelations(id: number, signal?: AbortSignal): Promise<FranchiseRelations>
    /**
     * The same relations when the anime page's Details tab already fetched
     * that entry in full, without a request; otherwise undefined.
     */
    relationsFromDetails(id: number): FranchiseRelations | undefined
}
