/**
 * Token counting utilities.
 * Uses tiktoken for accurate counts. Falls back to a fast approximation
 * (chars/4) when the WASM module is unavailable (e.g. in VS Code extension sandbox).
 */

let encoder: { encode: (text: string) => Uint32Array } | null = null
let encoderFailed = false

async function getEncoder() {
  if (encoder || encoderFailed) return encoder
  try {
    // tiktoken is optional — may not load in all environments
    const { get_encoding } = await import('tiktoken')
    encoder = get_encoding('cl100k_base') // works for GPT-4 and Claude
    return encoder
  } catch {
    encoderFailed = true
    return null
  }
}

/**
 * Count tokens in a string.
 * Uses tiktoken cl100k_base for accuracy when available,
 * falls back to chars/4 approximation otherwise.
 *
 * Note: This is synchronous for compatibility with the memory reader.
 * Async encoding is done by the budget manager.
 */
export function countTokens(text: string): number {
  if (!encoder) {
    // Fast approximation: average English token is ~4 chars
    return Math.ceil(text.length / 4)
  }
  return encoder.encode(text).length
}

/**
 * Initialize the encoder eagerly. Call this at startup to ensure
 * countTokens() uses accurate counts.
 */
export async function initTokenizer(): Promise<void> {
  await getEncoder()
}

/**
 * Returns the approximate token budget remaining after subtracting
 * a system prompt overhead.
 */
export function effectiveBudget(budget: number, systemPromptTokens = 500): number {
  return Math.max(0, budget - systemPromptTokens)
}

/** Model context window limits (input tokens) */
export const MODEL_CONTEXT_LIMITS: Record<string, number> = {
  // Anthropic
  'claude-sonnet-4-6': 200_000,
  'claude-sonnet-4-5': 200_000,
  'claude-opus-4':     200_000,
  'claude-haiku-3-5':  200_000,
  // OpenAI
  'gpt-4.1':     128_000,
  'gpt-4o':      128_000,
  'gpt-4o-mini': 128_000,
  'o3':          200_000,
  'o4-mini':     200_000,
  // GitHub Copilot
  'copilot':     200_000,
}
