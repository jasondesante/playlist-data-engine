/**
 * The shared search tokenizer (codec/normalize.ts): builder, reader query
 * path, and any local seam must all agree exactly, so normalization +
 * trigram extraction are pinned here — accents, case, punctuation,
 * whitespace collapse, padding for short queries, astral code points.
 * (The encode→decode round-trip case lives in the ApeTapes suite, where
 * the builder side exists.)
 */
import { describe, expect, it } from 'vitest';
import { normalizeSearchText, searchTrigrams } from '../../src/directory/codec/normalize.js';

describe('normalizeSearchText', () => {
    it('lowercases and trims', () => {
        expect(normalizeSearchText('  Hello World  ')).toBe('hello world');
    });

    it('folds accents so beyoncé matches beyonce', () => {
        expect(normalizeSearchText('Beyoncé')).toBe('beyonce');
        expect(normalizeSearchText('STRFKR × M83 — Café Del Mar')).toBe('strfkr m83 cafe del mar');
    });

    it('maps punctuation to single spaces and collapses runs', () => {
        expect(normalizeSearchText('track_name!!!remix.....[2019]')).toBe('track name remix 2019');
        expect(normalizeSearchText('a    b\t\tc')).toBe('a b c');
    });

    it('keeps digits', () => {
        expect(normalizeSearchText('Dreamloop #1161')).toBe('dreamloop 1161');
    });
});

describe('searchTrigrams', () => {
    it('produces sorted, deduplicated trigrams over the padded text', () => {
        expect(searchTrigrams('abc')).toEqual([' ab', 'abc', 'bc ']);
        expect(searchTrigrams('aa')).toEqual([' aa', 'aa ']);
    });

    it('a one-edit typo still shares most trigrams with the source', () => {
        const indexed = new Set(searchTrigrams('strfkr'));
        const typo = searchTrigrams('strfk');
        const shared = [...typo].filter(t => indexed.has(t)).length;
        expect(shared).toBeGreaterThanOrEqual(2);
    });

    it('empty text yields no trigrams', () => {
        expect(searchTrigrams('')).toEqual([]);
        expect(searchTrigrams('!!!')).toEqual([]);
    });
});

describe('astral-code-point trigrams', () => {
    // Trigrams sliced through surrogate pairs produced lone-surrogate keys
    // that TextEncoder rewrote to U+FFFD at write time — the decoded
    // dictionary then violated its own sort order. Code-point windows are
    // the fix; this pins the window behavior on hostile text.
    const docs = [
        'Gas Station Mentality',
        '🌀🌀🌀 remix (folkéd & poppin)',
        '日本語のタイトル test',
        'سلام عليكم ورحمة',
        '𝕄𝕒𝕥𝕙 𝕤𝕪𝕞𝕓𝕠𝕝𝕤 + 中文 + emoji 🎸🎶',
        'a',
    ];

    const hasLoneSurrogate = (s: string): boolean => {
        for (let i = 0; i < s.length; i++) {
            const c = s.charCodeAt(i);
            if (c >= 0xd800 && c <= 0xdbff) {
                const low = i + 1 < s.length ? s.charCodeAt(i + 1) : 0;
                if (low < 0xdc00 || low > 0xdfff) return true;
                i++;
            } else if (c >= 0xdc00 && c <= 0xdfff) return true;
        }
        return false;
    };

    it('code-point windows keep the dictionary strictly ascending, no lone surrogates', () => {
        for (const doc of docs) {
            const keys = searchTrigrams(doc);
            for (let i = 1; i < keys.length; i++) expect(keys[i - 1] < keys[i]).toBe(true);
            for (const key of keys) expect(hasLoneSurrogate(key)).toBe(false);
        }
    });
});
