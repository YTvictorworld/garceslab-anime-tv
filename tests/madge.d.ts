// The part of madge's Node API that tests/import-cycles.test.ts uses (madge ships no types).
declare module "madge" {
    type MadgeResult = { circular(): string[][] }
    export default function madge(path: string, config?: { fileExtensions?: string[], tsConfig?: string }): Promise<MadgeResult>
}
