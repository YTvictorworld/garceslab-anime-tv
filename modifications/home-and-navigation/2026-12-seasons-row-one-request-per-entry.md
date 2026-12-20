# The seasons row asks for each entry only once (#122)

Date: 2026-12
Files: `src/features/seasons/application/use-anime-franchise.ts`, `tests/seasons-data.test.ts`

## 2026-12 (seasons row duplicate request, #118)

- **Walk plan** (`use-anime-franchise.ts`): the next plan counts the relations the Details tab
  already has, as the first plan does. Counting only answered queries shrank the plan back to
  the open entry on the first answer, which cancelled the next entry's request and sent it again
  when the plan grew.
- The test in `tests/seasons-data.test.ts` that locked the old behaviour now checks that no
  request is cancelled and each missing entry is asked once; doc in `docs/features/seasons.md`.
