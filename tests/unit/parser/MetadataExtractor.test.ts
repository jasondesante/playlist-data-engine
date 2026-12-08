import { describe, it, expect } from 'vitest';
import { MetadataExtractor } from '../../../src/core/parser/MetadataExtractor';

describe('MetadataExtractor.extractDescription', () => {
    it('returns the canonical flat description', () => {
        expect(MetadataExtractor.extractDescription({ description: 'A thick tune' })).toBe('A thick tune');
    });

    it('walks the flat priority queue', () => {
        expect(MetadataExtractor.extractDescription({ track_description: 'scoped' })).toBe('scoped');
        expect(MetadataExtractor.extractDescription({ trackDescription: 'camel' })).toBe('camel');
        expect(MetadataExtractor.extractDescription({ description_text: 'text' })).toBe('text');
        expect(MetadataExtractor.extractDescription({ desc: 'short' })).toBe('short');
        expect(MetadataExtractor.extractDescription({ blurb: 'blurby' })).toBe('blurby');
    });

    it('prefers description over lower-priority variants', () => {
        expect(MetadataExtractor.extractDescription({ description: 'canonical', desc: 'short' })).toBe('canonical');
    });

    it('skips empty strings and non-strings', () => {
        expect(MetadataExtractor.extractDescription({ description: '', desc: 'fallback' })).toBe('fallback');
        expect(MetadataExtractor.extractDescription({ description: 42, desc: 'fallback' })).toBe('fallback');
    });

    it('reads an OpenSea-style attributes trait', () => {
        const data = {
            attributes: [
                { trait_type: 'Artist', value: 'Someone' },
                { trait_type: 'DESCRIPTION', value: 'from attributes' },
            ],
        };
        expect(MetadataExtractor.extractDescription(data)).toBe('from attributes');
    });

    it('deep-searches nested objects (e.g. properties.description)', () => {
        expect(
            MetadataExtractor.extractDescription({ properties: { description: 'nested' } })
        ).toBe('nested');
    });

    it('prefers shallow matches over deeper ones', () => {
        expect(
            MetadataExtractor.extractDescription({
                outer: { description: 'shallow-ish' },
                deep: { deeper: { description: 'deepest' } },
            })
        ).toBe('shallow-ish');
    });

    it('does not descend into arrays (array items carry their own scoped text)', () => {
        expect(
            MetadataExtractor.extractDescription({ mixes: [{ name: 'Night Mix', description: 'mix blurb' }] })
        ).toBeNull();
    });

    it('returns null when nothing matches', () => {
        expect(MetadataExtractor.extractDescription({ title: 'nope' })).toBeNull();
    });
});

describe('MetadataExtractor.extractAlbumDescription', () => {
    it('reads flat album_description variants', () => {
        expect(MetadataExtractor.extractAlbumDescription({ album_description: 'LP notes' })).toBe('LP notes');
        expect(MetadataExtractor.extractAlbumDescription({ albumDescription: 'LP camel' })).toBe('LP camel');
    });

    it('searches inside an album object', () => {
        expect(MetadataExtractor.extractAlbumDescription({ album: { description: 'about the record' } })).toBe('about the record');
        expect(MetadataExtractor.extractAlbumDescription({ album: { liner_notes: 'liner' } })).toBe('liner');
        expect(MetadataExtractor.extractAlbumDescription({ album: { notes: 'notes' } })).toBe('notes');
    });

    it('ignores an album that is a plain name string (the common case)', () => {
        expect(MetadataExtractor.extractAlbumDescription({ album: 'Night Moves' })).toBeNull();
    });

    it('never picks up the track description', () => {
        expect(MetadataExtractor.extractAlbumDescription({ description: 'track text' })).toBeNull();
    });
});

describe('MetadataExtractor.extractAlbum', () => {
    it('reads flat album variants, including exact-case-insensitive keys', () => {
        expect(MetadataExtractor.extractAlbum({ album: 'Boi Womyn Man Gyrl' })).toBe('Boi Womyn Man Gyrl');
        expect(MetadataExtractor.extractAlbum({ albumTitle: 'LP' })).toBe('LP');
        expect(MetadataExtractor.extractAlbum({ album_name: 'LP' })).toBe('LP');
        expect(MetadataExtractor.extractAlbum({ Album: 'LP' })).toBe('LP');
    });

    it('reads an /album/i OpenSea trait (the wizard shape without the flat field)', () => {
        expect(MetadataExtractor.extractAlbum({
            attributes: [{ trait_type: 'Album', value: 'Boi Womyn Man Gyrl' }],
        })).toBe('Boi Womyn Man Gyrl');
    });

    it('reads album.title inside an album object', () => {
        expect(MetadataExtractor.extractAlbum({ album: { title: 'LP', year: 2016 } })).toBe('LP');
    });

    it('reads project.title on a record-shaped project (the wizard LP shape)', () => {
        expect(MetadataExtractor.extractAlbum({
            project: {
                title: 'Boi Womyn Man Gyrl',
                artwork: { uri: 'https://arweave.net/x' },
                type: 'LP',
                artist: 'Cosmo Doris',
            },
        })).toBe('Boi Womyn Man Gyrl');
    });

    it('excludes title-only projects — their title is the track name', () => {
        expect(MetadataExtractor.extractAlbum({ project: { title: 'Sanctified' } })).toBeNull();
    });

    it('never mistakes album imagery or other fields for the album name', () => {
        expect(MetadataExtractor.extractAlbum({ image_album: 'https://i', description: 'words' })).toBeNull();
    });
});

describe('MetadataExtractor.extractArtistDescription', () => {
    it('reads flat artist_description and bio variants', () => {
        expect(MetadataExtractor.extractArtistDescription({ artist_description: 'bio text' })).toBe('bio text');
        expect(MetadataExtractor.extractArtistDescription({ artistDescription: 'camel text' })).toBe('camel text');
        expect(MetadataExtractor.extractArtistDescription({ artist_bio: 'bio' })).toBe('bio');
        expect(MetadataExtractor.extractArtistDescription({ artistBio: 'camel bio' })).toBe('camel bio');
    });

    it('searches inside an artist object', () => {
        expect(MetadataExtractor.extractArtistDescription({ artist: { description: 'desc' } })).toBe('desc');
        expect(MetadataExtractor.extractArtistDescription({ artist: { bio: 'bio' } })).toBe('bio');
        expect(MetadataExtractor.extractArtistDescription({ artist: { about: 'about' } })).toBe('about');
    });

    it('ignores an artist that is a plain name string (the common case)', () => {
        expect(MetadataExtractor.extractArtistDescription({ artist: 'Night Moves' })).toBeNull();
    });

    it('never picks up the track description', () => {
        expect(MetadataExtractor.extractArtistDescription({ description: 'track text' })).toBeNull();
    });

    it('reads an artist_bio OpenSea attribute (the corpus shape)', () => {
        expect(MetadataExtractor.extractArtistDescription({
            attributes: [{ trait_type: 'artist_bio', value: 'trait bio' }],
        })).toBe('trait bio');
    });
});

describe('MetadataExtractor.extractArtistSocials', () => {
    it('reads flat artist_socials maps', () => {
        expect(MetadataExtractor.extractArtistSocials({
            artist_socials: { website: 'https://a.example', instagram: 'https://instagram.com/a' },
        })).toEqual({ website: 'https://a.example', instagram: 'https://instagram.com/a' });
    });

    it('reads the corpus artist link fields into the website slot', () => {
        expect(MetadataExtractor.extractArtistSocials({ artist_external_url: 'https://a.example' }))
            .toEqual({ website: 'https://a.example' });
        expect(MetadataExtractor.extractArtistSocials({ artist_link: 'https://b.example' }))
            .toEqual({ website: 'https://b.example' });
    });

    it('reads vocabulary attributes, case-insensitively, folding twitter into x', () => {
        expect(MetadataExtractor.extractArtistSocials({
            attributes: [{ trait_type: 'Twitter', value: '@someone' }],
        })).toEqual({ x: 'https://x.com/someone' });
    });

    it('collects social keys inside an artist object, shallowest first', () => {
        expect(MetadataExtractor.extractArtistSocials({
            artist: { name: 'A', socials: { discord: 'https://discord.gg/a' }, website: 'https://a.example' },
        })).toEqual({ website: 'https://a.example', discord: 'https://discord.gg/a' });
    });

    it('folds external_url / external_link into one website slot, first wins', () => {
        expect(MetadataExtractor.extractArtistSocials({ artist_socials: { external_url: 'https://a.example', external_link: 'https://b.example' } }))
            .toEqual({ website: 'https://a.example' });
    });

    it('ignores non-URL values, plain name artists, and social-free metadata', () => {
        expect(MetadataExtractor.extractArtistSocials({ artist: 'Night Moves' })).toBeNull();
        expect(MetadataExtractor.extractArtistSocials({ artist_website: 'not-a-url' })).toBeNull();
        expect(MetadataExtractor.extractArtistSocials({ description: 'track text' })).toBeNull();
    });
});

describe('MetadataExtractor.extractArtistImageUrl', () => {
    it('prefers explicit artist_avatar fields', () => {
        expect(MetadataExtractor.extractArtistImageUrl({
            artist_avatar_uri: 'https://x/avatar-uri',
            artist_avatar: 'https://x/avatar',
            image_artist: 'https://x/artist',
            image: 'https://x/cover',
        })).toBe('https://x/avatar-uri');
        expect(MetadataExtractor.extractArtistImageUrl({ artist_avatar: 'https://x/avatar' })).toBe('https://x/avatar');
        expect(MetadataExtractor.extractArtistImageUrl({ artistAvatar: 'https://x/camel' })).toBe('https://x/camel');
    });

    it('reads the resized avatar variant before the artist image family', () => {
        expect(MetadataExtractor.extractArtistImageUrl({
            artist_avatar_preview: 'https://x/preview',
            image_artist_large: 'https://x/large',
        })).toBe('https://x/preview');
    });

    it('walks the Contract Wizard image_artist family in size order', () => {
        expect(MetadataExtractor.extractArtistImageUrl({
            image_artist_large: 'https://x/large',
            image_artist: 'https://x/main',
        })).toBe('https://x/large');
        expect(MetadataExtractor.extractArtistImageUrl({
            image_artist: 'https://x/main',
            image_artist_small: 'https://x/small',
        })).toBe('https://x/main');
        expect(MetadataExtractor.extractArtistImageUrl({ image_artist_small: 'https://x/small' })).toBe('https://x/small');
        expect(MetadataExtractor.extractArtistImageUrl({ image_artist_thumb: 'https://x/thumb' })).toBe('https://x/thumb');
        expect(MetadataExtractor.extractArtistImageUrl({ imageArtist: 'https://x/camel' })).toBe('https://x/camel');
    });

    it('falls through to creator_thumbnail', () => {
        expect(MetadataExtractor.extractArtistImageUrl({ creator_thumbnail: 'https://x/creator' })).toBe('https://x/creator');
    });

    it('reads attributes.artist_avatar in object and OpenSea array form', () => {
        expect(MetadataExtractor.extractArtistImageUrl({
            attributes: { artist_avatar: 'https://x/attr-obj' },
        })).toBe('https://x/attr-obj');
        expect(MetadataExtractor.extractArtistImageUrl({
            attributes: [{ trait_type: 'Artist Avatar', value: 'https://x/attr-sea' }],
        })).toBe('https://x/attr-sea');
    });

    it('reads a nested artist object (but not a plain name string)', () => {
        expect(MetadataExtractor.extractArtistImageUrl({ artist: { image: 'https://x/nested' } })).toBe('https://x/nested');
        expect(MetadataExtractor.extractArtistImageUrl({ artist: { avatarUrl: 'https://x/nested-url' } })).toBe('https://x/nested-url');
        expect(MetadataExtractor.extractArtistImageUrl({ artist: 'Just A Name' })).toBeNull();
    });

    it('never returns the track cover art', () => {
        expect(MetadataExtractor.extractArtistImageUrl({ image: 'https://x/cover', image_small: 'https://x/cover-small' })).toBeNull();
    });

    it('never returns artist_hero (a banner, not an avatar)', () => {
        expect(MetadataExtractor.extractArtistImageUrl({ artist_hero: 'https://x/hero' })).toBeNull();
    });

    it('returns null when nothing matches', () => {
        expect(MetadataExtractor.extractArtistImageUrl({ name: 'nope' })).toBeNull();
    });

    it('reports the winning field via extractArtistImageSource', () => {
        expect(MetadataExtractor.extractArtistImageSource({ image_artist: 'https://x/main' })).toEqual({
            url: 'https://x/main',
            field: 'image_artist',
        });
        expect(MetadataExtractor.extractArtistImageSource({ creator_thumbnail: 'https://x/creator' })?.field).toBe('creator_thumbnail');
        expect(MetadataExtractor.extractArtistImageSource({ image: 'https://x/cover' })).toBeNull();
    });

    it('skips empty strings and non-strings', () => {
        expect(MetadataExtractor.extractArtistImageUrl({ artist_avatar: '', image_artist: 42, creator_thumbnail: 'https://x/creator' })).toBe('https://x/creator');
    });
});

describe('MetadataExtractor.extractAlbumImageUrl', () => {
    it('prefers the explicit album cover fields', () => {
        expect(MetadataExtractor.extractAlbumImageUrl({
            image_album: 'https://x/album',
            image: 'https://x/track',
        })).toBe('https://x/album');
        expect(MetadataExtractor.extractAlbumImageUrl({ imageAlbum: 'https://x/camel' })).toBe('https://x/camel');
        expect(MetadataExtractor.extractAlbumImageUrl({ image_album_small: 'https://x/album-small' })).toBe('https://x/album-small');
    });

    it('reads the Nina structured artwork family in size order', () => {
        expect(MetadataExtractor.extractAlbumImageUrl({
            artwork: { uri: 'https://x/art-uri', large: 'https://x/art-large' },
        })).toBe('https://x/art-uri');
        expect(MetadataExtractor.extractAlbumImageUrl({ artwork: { large: 'https://x/art-large' } })).toBe('https://x/art-large');
        expect(MetadataExtractor.extractAlbumImageUrl({ artwork: { thumb: 'https://x/art-thumb' } })).toBe('https://x/art-thumb');
    });

    it('reads the Nina D2/D3 body artwork and project artwork', () => {
        expect(MetadataExtractor.extractAlbumImageUrl({ body: { artwork: { info: { uri: 'https://x/body' } } } })).toBe('https://x/body');
        expect(MetadataExtractor.extractAlbumImageUrl({ project: { artwork: { uri: 'https://x/project' } } })).toBe('https://x/project');
    });

    it('falls back to the generic image chain', () => {
        expect(MetadataExtractor.extractAlbumImageUrl({ image: 'https://x/track' })).toBe('https://x/track');
        expect(MetadataExtractor.extractAlbumImageUrl({ image_small: 'https://x/small' })).toBe('https://x/small');
        expect(MetadataExtractor.extractAlbumImageUrl({ primaryMedia: { uri: 'https://x/primary' } })).toBe('https://x/primary');
    });

    it('returns null when there is no image at all', () => {
        expect(MetadataExtractor.extractAlbumImageUrl({ name: 'nope' })).toBeNull();
    });

    it('reports the winning field via extractAlbumImageSource', () => {
        expect(MetadataExtractor.extractAlbumImageSource({ image_album: 'https://x/album' })).toEqual({
            url: 'https://x/album',
            field: 'image_album',
        });
        expect(MetadataExtractor.extractAlbumImageSource({ artwork: { large: 'https://x/large' } })?.field).toBe('artwork.large');
        expect(MetadataExtractor.extractAlbumImageSource({ image: 'https://x/track' })?.field).toBe('image');
    });
});

describe('MetadataExtractor.extractImageSource', () => {
    it('keeps the extractImageUrl flat priority order', () => {
        expect(MetadataExtractor.extractImageSource({ image_small: 'https://x/small', image: 'https://x/full' })).toEqual({
            url: 'https://x/small',
            field: 'image_small',
        });
    });

    it('reads the added artwork size variants and labels them', () => {
        expect(MetadataExtractor.extractImageSource({ artwork: { large: 'https://x/large' } })).toEqual({
            url: 'https://x/large',
            field: 'artwork.large',
        });
        expect(MetadataExtractor.extractImageSource({ artwork: { still: 'https://x/still' } })?.field).toBe('artwork.still');
    });

    it('extractImageThumbUrl falls back to artwork.thumb', () => {
        expect(MetadataExtractor.extractImageThumbUrl({ artwork: { thumb: 'https://x/thumb' } })).toBe('https://x/thumb');
        expect(MetadataExtractor.extractImageThumbUrl({ image_thumb: 'https://x/t' })).toBe('https://x/t');
    });
});
