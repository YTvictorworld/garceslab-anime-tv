// The part of madge's Node API that tests/import-cycles.test.ts and tests/folder-aliases.test.ts
// use (madge ships no types).
declare module "madge" {
    type MadgeResult = {
        circular(): string[][]
        /** Each file and the files it imports, relative to the folder given to madge(). */
        obj(): Record<string, string[]>
        /** skipped: the imports madge couldn't resolve. */
        warnings(): { skipped: string[] }
    }
    export default function madge(path: string, config?: { fileExtensions?: string[], tsConfig?: string }): Promise<MadgeResult>
}
