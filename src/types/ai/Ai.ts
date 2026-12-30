export type AIProviderId = "ollama" | "anthropic" | "openai" | "google"
export type AiFeatureState = "starting" | "listening" | "stopped" | "error" | "llm_paused"

export interface AiFeatureStatus {
    state: AiFeatureState
    message?: string
    keyless?: boolean
}

export interface MatchResult {
    type: "scripture" | "scripture_version" | "lyrics" | "quote" | "announcement" | "empty"
    content: string // "scripture" = reference (e.g., "Genesis 1:1")
    confidence: number // 1-100

    explicit?: boolean // the verse was named, not guessed from the words
    scriptureMatchType?: "content"
    isWeak?: boolean // the matching words are also said in everyday speech
    scriptureTranslation?: string
    scriptureIsNewTranslation?: boolean
    scriptureIsRequestedTranslation?: boolean // asked for by the speaker
}

export interface AiSuggestion {
    id: string
    action: string
    content: string
    timestamp: number
    confidence: number
    trigger?: () => void

    scriptureTranslation?: string
}

/** verses that match a description, the operator picks one */
export interface FinderState {
    description: string
    results: { reference: string; text: string }[]
}

// models

export interface EngineStatus {
    ready: boolean
    error?: string
    unsupported?: boolean

    localPath?: string | null
    downloadedModels?: string[]
}

export interface AiSetupOptions {
    action: "download" | "cancel" | "delete" | "verify"
    engineId: string
    modelId?: string
    customPath?: string
}

export interface LLMCompletionOptions {
    systemPrompt?: string
    prompt: string
    jsonSchema?: any
    temperature?: number
    maxTokens?: number
    signal?: AbortSignal
}
