// Text preparation for reading a message aloud. Pure functions, shared by the
// frontend bundle (app.tsx) and the tests.

/** Characters one click reads at most; the rest is left out. */
export const MAX_TOTAL_CHARS = 8000;
/** Characters the server takes in one request. */
export const MAX_CHUNK_CHARS = 2500;
/** The first chunk is short, so that playback starts quickly. */
const FIRST_CHUNK_CHARS = 300;
const CHUNK_CHARS = 1200;

/**
 * The words of a message as a listener should hear them: code blocks, link
 * targets, bare URLs and Markdown markup are left out.
 */
export function speakableText(text: string): string {
  return text
    .replace(/```[\s\S]*?(```|$)/g, "\n")
    .replace(/!\[([^\]]*)\]\([^)]*\)/g, "$1")
    .replace(/\[([^\]]+)\]\([^)]*\)/g, "$1")
    .replace(/<?https?:\/\/[^\s>)]+>?/g, "")
    .replace(/`([^`]*)`/g, "$1")
    .replace(/^[ \t]{0,3}#{1,6}[ \t]+/gm, "")
    .replace(/^[ \t]{0,3}>[ \t]?/gm, "")
    .replace(/^[ \t]*(?:[-*+]|\d+[.)])[ \t]+/gm, "")
    .replace(/^[ \t]*\|?(?:[ \t]*:?-{3,}:?[ \t]*\|)+[ \t]*:?-*:?[ \t]*$/gm, "")
    .replace(/\|/g, ", ")
    .replace(/(\*\*|__|~~)(.+?)\1/g, "$2")
    .replace(/(^|[\s(])[*_]([^*_\n]+)[*_](?=[\s).,;:!?]|$)/g, "$1$2")
    .replace(/^[ \t]*(?:-{3,}|\*{3,}|_{3,})[ \t]*$/gm, "")
    .replace(/[ \t]+/g, " ")
    .replace(/ *\n */g, "\n")
    .replace(/\n{3,}/g, "\n\n")
    .trim();
}

/** Cut `text` at the last sentence or word end before `limit`. */
function cutAt(text: string, limit: number): number {
  if (text.length <= limit) return text.length;
  // The character after the cut must be whitespace, so look one further.
  const window = text.slice(0, limit + 1);
  for (const pattern of [/\n\n/g, /[.!?…]\s/g, /\n/g, /[,;:]\s/g, /\s/g]) {
    let end = -1;
    for (const match of window.matchAll(pattern)) {
      const after = match.index + match[0].length;
      if (after <= limit + 1) end = match.index + match[0].trimEnd().length;
    }
    if (end > limit / 3) return end;
  }
  return limit;
}

/**
 * Split the text into requests: a short first one, then larger ones, each
 * ending at a paragraph, sentence or word boundary where possible.
 */
export function splitIntoChunks(
  text: string,
  maxTotal: number = MAX_TOTAL_CHARS,
): { chunks: string[]; truncated: boolean } {
  let rest = text.trim();
  let truncated = false;
  if (rest.length > maxTotal) {
    rest = rest.slice(0, cutAt(rest, maxTotal)).trim();
    truncated = true;
  }
  const chunks: string[] = [];
  while (rest.length > 0) {
    const limit = chunks.length === 0 ? FIRST_CHUNK_CHARS : CHUNK_CHARS;
    const end = cutAt(rest, limit);
    const chunk = rest.slice(0, end).trim();
    if (chunk.length > 0) chunks.push(chunk);
    rest = rest.slice(end).trim();
  }
  return { chunks, truncated };
}
