/**
 * Search text normalization — the ONE tokenizer shared by the trigram
 * builder, the reader's query path, and the local search seam. All three
 * MUST agree exactly or the index and the queries drift apart.
 *
 * Pipeline: lowercase → accent-fold (NFD, strip combining marks) → every
 * non-letter/non-digit becomes a space → collapse whitespace → trim.
 * Trigrams are sliding 3-CODE-POINT windows over the PADDED string —
 * code points, never code units: a code-unit window slices surrogate
 * pairs and produces lone-surrogate keys that TextEncoder rewrites to
 * U+FFFD at write time (breaking the dictionary's sort order). Padding
 * means 1–2 character queries still hit the boundary trigrams their
 * padded counterparts were indexed with.
 */

const NON_WORD = /[^\p{L}\p{N}]+/gu;
const COMBINING = /\p{M}/gu;

export function normalizeSearchText(raw: string): string {
    return raw
        .toLowerCase()
        .normalize('NFD')
        .replace(COMBINING, '')
        .replace(NON_WORD, ' ')
        .replace(/\s+/g, ' ')
        .trim();
}

/** Sliding trigrams over the padded normalized text, deduplicated and
 *  sorted (code-unit order — the dictionary's order). Empty when the
 *  normalized text is empty. */
export function searchTrigrams(raw: string): string[] {
    const units = Array.from(` ${normalizeSearchText(raw)} `);
    const set = new Set<string>();
    for (let i = 0; i + 3 <= units.length; i++) set.add(units.slice(i, i + 3).join(''));
    return Array.from(set).sort();
}
