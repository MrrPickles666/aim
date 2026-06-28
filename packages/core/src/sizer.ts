/**
 * Content sizing utilities.
 * AIM is model-agnostic — we size memories by character count,
 * not by model-specific token limits.
 */

/**
 * Returns the character count of a string.
 * Used as a fast, model-independent proxy for content size.
 */
export function sizeContent(text: string): number {
  return text.length
}
