/**
 * Trigram query path — pure functions over a decoded search section.
 * The reader fetches the section (readSectionRaw: one range GET,
 * attestation-verified, session-cached) and builds a SearchIndex; a
 * query normalizes through the SHARED tokenizer, counts trigram hits
 * per candidate, and ranks by LENGTH-NORMALIZED relevance:
 *
 *   score = (matched ÷ query trigrams) × (matched ÷ doc trigrams)
 *
 * The second factor is the anti-bias term: a 200-entry playlist's
 * document matches SOME of any query's trigrams — without dividing by
 * the document's own size, big documents would outrank exact matches.
 * Result values are rowids/ordinals in the caller's space — record
 * fetching stays with the reader.
 */

import { decodeSearchHeader, decodeSearchSlice, findTrigram, type SearchSectionHeader } from '../codec/decodeSearch.js';
import { searchTrigrams } from '../codec/normalize.js';

/** Multiplier for documents containing the ENTIRE query as one contiguous
 *  stretch of gram hits (see rankedQuery). */
const PHRASE_PREMIUM = 1.5;

export interface SearchIndex {
    body: Uint8Array;
    header: SearchSectionHeader;
}

/** aDocCount/bDocCount come from the opened extract's counts (chunk-0). */
export function openSearchIndex(body: Uint8Array, aDocCount: number, bDocCount: number): SearchIndex {
    return { body, header: decodeSearchHeader(body, aDocCount, bDocCount) };
}

export interface RankedHit {
    /** Track rowid / artist ordinal / playlist rowid — the caller's space. */
    value: number;
    /** Length-normalized matched fraction, scaled by the contiguous-run
     *  factor (1 = every query trigram hit contiguously — a real phrase
     *  match — in a document made only of the query). */
    score: number;
    matched: number;
    /** Longest consecutive run of matched query-trigram positions. A run
     *  of `matched` means the query matched as one contiguous phrase;
     *  scattered singles mean the grams came from unrelated words. */
    run: number;
}

export function rankedQuery(index: SearchIndex, query: string, ns: 'a' | 'b'): RankedHit[] {
    const grams = searchTrigrams(query);
    if (grams.length === 0) return [];
    const docGrams = ns === 'a' ? index.header.aDocGrams : index.header.bDocGrams;
    /** doc → WHICH query positions hit it, ascending. Contiguity of these
     *  positions is what separates a real phrase match from gram soup. */
    const positions = new Map<number, number[]>();
    for (let pos = 0; pos < grams.length; pos++) {
        const idx = findTrigram(index.header, grams[pos]);
        if (idx < 0) continue;
        const lists = decodeSearchSlice(index.body, index.header, idx);
        const list = ns === 'a' ? lists.a : lists.b;
        for (let i = 0; i < list.length; i++) {
            const value = list[i];
            const seq = positions.get(value);
            if (seq) {
                if (seq[seq.length - 1] !== pos) seq.push(pos);
            } else {
                positions.set(value, [pos]);
            }
        }
    }
    if (positions.size === 0) return [];
    const hits: RankedHit[] = [];
    for (const [value, seq] of positions) {
        const matched = seq.length;
        let run = 1;
        let best = 1;
        for (let i = 1; i < seq.length; i++) {
            run = seq[i] === seq[i - 1] + 1 ? run + 1 : 1;
            if (run > best) best = run;
        }
        const docLen = docGrams[value] || grams.length;
        // Contiguous phrase matches keep their full score; scattered grams
        // earn as little as half — a long document collecting unrelated
        // fragments must not rival a real word match.
        const runFactor = 0.5 + 0.5 * (best / matched);
        // Full-phrase premium: when EVERY query trigram is present and the
        // hits form one uninterrupted stretch of the gram list, the
        // document contains the entire query. Length normalization
        // otherwise caps long names at their own size — without this, a
        // playlist titled with the whole query loses to a short title
        // holding half of it.
        const phrase = matched === grams.length && best === matched;
        hits.push({
            value,
            score: (matched / grams.length) * (matched / docLen) * (phrase ? runFactor * PHRASE_PREMIUM : runFactor),
            matched,
            run: best,
        });
    }
    hits.sort((x, y) => y.score - x.score || x.value - y.value);
    return hits;
}
