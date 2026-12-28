import * as React from "react"
import type { SubtitleTranslationPorts } from "./ports.ts"

/**
 * The translated subtitle track's own context: which implementation of its
 * ports it uses. src/composition/providers/subtitle-translation-provider.tsx
 * fills it for the app.
 */
export const SubtitleTranslationPortsContext = React.createContext<SubtitleTranslationPorts | null>(null)

export function useSubtitleTranslationPorts(): SubtitleTranslationPorts {
    const ports = React.useContext(SubtitleTranslationPortsContext)
    if (!ports) throw new Error("Subtitle translation: no SubtitleTranslationProvider above this component (src/composition/providers)")
    return ports
}
