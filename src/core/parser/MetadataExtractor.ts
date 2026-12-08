/**
 * Metadata extraction with priority queue logic
 * Based on specs/001-core-engine/SPEC.md
 */

/** A resolved image URL plus the metadata field it came from. */
export interface ExtractedImageSource {
    url: string;
    field: string;
}

export class MetadataExtractor {
    /**
     * Extract primary (compressed) audio URL with priority:
     * 1. mp3_url (Standard web audio - preferred)
     * 2. lossy_audio (Compressed)
     * 3. audio_url (Explicit audio field)
     * 4. audio (Bare audio field — some platforms use this instead of audio_url)
     * 5. lossless_audio (High fidelity - larger files)
     * 6. animation_url (OpenSea standard - often audio, but could be video)
     * 7. multimedia_url (Alternative media field)
     */
    static extractAudioUrl(data: Record<string, unknown>): string | null {
        const compressedPriorities = ['mp3_url', 'mp3Url', 'lossy_audio', 'lossyAudio', 'audio_url', 'audioUrl', 'audio', 'lossless_audio', 'losslessAudio', 'animation_url', 'animationUrl', 'multimedia_url', 'multimediaUrl'];

        for (const key of compressedPriorities) {
            if (data[key] && typeof data[key] === 'string') {
                return data[key];
            }
        }

        return null;
    }

    /**
     * Extract the highest-fidelity audio URL the track offers — best
     * available, not a guarantee. A track whose only source is an mp3 gets
     * that back rather than null.
     */
    static extractAudioUrlLossless(data: Record<string, unknown>): string | null {
        const losslessPriorities = ['lossless_audio', 'losslessAudio', 'wav_url', 'wavUrl', 'flac_url', 'flacUrl', 'audio_url', 'audioUrl'];

        for (const key of losslessPriorities) {
            if (data[key] && typeof data[key] === 'string') {
                return data[key];
            }
        }

        return null;
    }

    /**
     * Extract image URL with priority:
     *
     * Flat fields (in array order):
     * 1. image_small / imageSmall — preferred: resized variant, cheap to load
     * 2. image / image_large / imageLarge — originals
     * 3. image_thumb / imageThumb — small thumbnail variant
     * 4. image_url / imageUrl / image_uri / imageUri / image_preview / imagePreview
     *
     * Nested object fields (checked if no flat match found):
     * - artwork.uri (Nina Protocol structured artwork)
     * - artwork.large / small / thumb / still (sized variants of the same image)
     * - project.artwork.uri (Project-level artwork)
     * - primaryMedia.uri (Primary media field)
     */
    static extractImageUrl(data: Record<string, unknown>): string | null {
        return MetadataExtractor.extractImageSource(data)?.url ?? null;
    }

    /**
     * Same chain as extractImageUrl, but reports which field won — callers
     * that show provenance (candidate choosers, audit tools) label the
     * result with it.
     */
    static extractImageSource(data: Record<string, unknown>): ExtractedImageSource | null {
        const priorities = ['image_small', 'imageSmall', 'image', 'image_large', 'imageLarge', 'image_thumb', 'imageThumb', 'image_url', 'imageUrl', 'image_uri', 'imageUri', 'image_preview', 'imagePreview'];

        for (const key of priorities) {
            if (data[key] && typeof data[key] === 'string') {
                return { url: data[key] as string, field: key };
            }
        }

        // Nested object fields — checked after flat fields
        const nested: Array<[string[], string]> = [
            [['artwork', 'uri'], 'artwork.uri'],
            [['artwork', 'large'], 'artwork.large'],
            [['artwork', 'small'], 'artwork.small'],
            [['artwork', 'thumb'], 'artwork.thumb'],
            [['artwork', 'still'], 'artwork.still'],
            [['project', 'artwork', 'uri'], 'project.artwork.uri'],
            [['primaryMedia', 'uri'], 'primaryMedia.uri'],
        ];
        for (const [path, field] of nested) {
            const uri = this.extractNestedUri(data, ...path);
            if (uri) return { url: uri, field };
        }

        return null;
    }

    /**
     * Extract the album/cover artwork URL. Album-scoped fields first, then
     * the generic track image chain (extractImageUrl) as fallback, so the
     * result is total on any token that has any image at all.
     *
     * Priority:
     * 1. image_album / imageAlbum — explicit album cover (Contract Wizard)
     * 2. artwork.uri → large → small → thumb → still (Nina structured artwork)
     * 3. body.artwork.info.uri (Nina D2/D3 dataset shape)
     * 4. project.artwork.uri (project/contract-level artwork)
     * 5. image_album_small / image_album_thumb (resized album variants)
     * 6. extractImageUrl (generic chain)
     */
    static extractAlbumImageUrl(data: Record<string, unknown>): string | null {
        return MetadataExtractor.extractAlbumImageSource(data)?.url ?? null;
    }

    /** Same chain as extractAlbumImageUrl, with field provenance. */
    static extractAlbumImageSource(data: Record<string, unknown>): ExtractedImageSource | null {
        const flat: Array<[string, string]> = [
            ['image_album', 'image_album'],
            ['imageAlbum', 'imageAlbum'],
            ['image_album_small', 'image_album_small'],
            ['imageAlbumSmall', 'imageAlbumSmall'],
            ['image_album_thumb', 'image_album_thumb'],
            ['imageAlbumThumb', 'imageAlbumThumb'],
        ];
        for (const [key, field] of flat) {
            if (data[key] && typeof data[key] === 'string') {
                return { url: data[key] as string, field };
            }
        }

        const nested: Array<[string[], string]> = [
            [['artwork', 'uri'], 'artwork.uri'],
            [['artwork', 'large'], 'artwork.large'],
            [['artwork', 'small'], 'artwork.small'],
            [['artwork', 'thumb'], 'artwork.thumb'],
            [['artwork', 'still'], 'artwork.still'],
            [['body', 'artwork', 'info', 'uri'], 'body.artwork.info.uri'],
            [['project', 'artwork', 'uri'], 'project.artwork.uri'],
        ];
        for (const [path, field] of nested) {
            const uri = this.extractNestedUri(data, ...path);
            if (uri) return { url: uri, field };
        }

        return MetadataExtractor.extractImageSource(data);
    }

    /**
     * Extract the artist identity image (avatar) URL from track metadata —
     * the image OF THE ARTIST, not the track's cover art. Returns null when
     * the metadata carries no artist image; callers decide their own
     * fallback (e.g. album artwork), never this class.
     *
     * Priority:
     * 1. artist_avatar_uri / artist_avatar — explicit avatar fields
     * 2. artist_avatar_preview (resized avatar variant)
     * 3. image_artist_large / image_artist / image_artist_small / image_artist_thumb
     *    (Contract Wizard artist image family — the most common artist image
     *    in practice)
     * 4. creator_thumbnail (creator portrait)
     * 5. attributes.artist_avatar — object-keyed attributes and OpenSea
     *    trait_type "artist_avatar"
     * 6. artist.image / artist.imageUrl / artist.avatar / artist.avatarUrl
     *    (nested artist object, when it is an object rather than a name string)
     *
     * artist_hero_* is deliberately excluded: it is a wide banner, not an
     * avatar. No deep search — it would return the track cover instead.
     */
    static extractArtistImageUrl(data: Record<string, unknown>): string | null {
        return MetadataExtractor.extractArtistImageSource(data)?.url ?? null;
    }

    /** Same chain as extractArtistImageUrl, with field provenance. */
    static extractArtistImageSource(data: Record<string, unknown>): ExtractedImageSource | null {
        const flat: Array<[string, string]> = [
            ['artist_avatar_uri', 'artist_avatar_uri'],
            ['artistAvatarUri', 'artistAvatarUri'],
            ['artist_avatar', 'artist_avatar'],
            ['artistAvatar', 'artistAvatar'],
            ['artist_avatar_preview', 'artist_avatar_preview'],
            ['artistAvatarPreview', 'artistAvatarPreview'],
            ['image_artist_large', 'image_artist_large'],
            ['imageArtistLarge', 'imageArtistLarge'],
            ['image_artist', 'image_artist'],
            ['imageArtist', 'imageArtist'],
            ['image_artist_small', 'image_artist_small'],
            ['imageArtistSmall', 'imageArtistSmall'],
            ['image_artist_thumb', 'image_artist_thumb'],
            ['imageArtistThumb', 'imageArtistThumb'],
            ['creator_thumbnail', 'creator_thumbnail'],
            ['creatorThumbnail', 'creatorThumbnail'],
        ];
        for (const [key, field] of flat) {
            if (data[key] && typeof data[key] === 'string' && data[key]) {
                return { url: data[key] as string, field };
            }
        }

        // attributes: object-keyed form ({ artist_avatar: "…" }) then the
        // OpenSea array form ([{ trait_type: "artist_avatar", value: "…" }])
        if (data.attributes && typeof data.attributes === 'object' && !Array.isArray(data.attributes)) {
            const v = (data.attributes as Record<string, unknown>).artist_avatar;
            if (typeof v === 'string' && v) {
                return { url: v, field: 'attributes.artist_avatar' };
            }
        }
        if (Array.isArray(data.attributes)) {
            const attr = data.attributes.find(
                (a: { trait_type?: unknown; value?: unknown }) =>
                    typeof a?.trait_type === 'string'
                    && a.trait_type.toLowerCase().replace(/\s+/g, '_') === 'artist_avatar'
                    && typeof a.value === 'string' && a.value
            );
            if (attr) {
                return { url: attr.value as string, field: 'attributes.artist_avatar' };
            }
        }

        const nested: Array<[string[], string]> = [
            [['artist', 'image'], 'artist.image'],
            [['artist', 'imageUrl'], 'artist.imageUrl'],
            [['artist', 'avatar'], 'artist.avatar'],
            [['artist', 'avatarUrl'], 'artist.avatarUrl'],
        ];
        for (const [path, field] of nested) {
            const uri = this.extractNestedUri(data, ...path);
            if (uri) return { url: uri, field };
        }

        return null;
    }

    /**
     * Extract thumbnail image URL directly from image_thumb fields.
     * Unlike extractImageUrl, this specifically targets thumbnail fields only.
     * Priority: image_thumb_url > image_thumb > artwork.thumb
     */
    static extractImageThumbUrl(data: Record<string, unknown>): string | null {
        // Check image_thumb_url first (preferred)
        if (data.image_thumb_url && typeof data.image_thumb_url === 'string') {
            return data.image_thumb_url;
        }

        // Fall back to image_thumb
        if (data.image_thumb && typeof data.image_thumb === 'string') {
            return data.image_thumb;
        }

        // Nina structured artwork thumbnail
        const artworkThumb = this.extractNestedUri(data, 'artwork', 'thumb');
        if (artworkThumb) {
            return artworkThumb;
        }

        return null;
    }

    /**
     * Extract name/title with priority (see specs/001-core-engine/SPEC.md):
     * 1. name
     * 2. title
     */
    static extractTitle(data: Record<string, unknown>): string | null {
        if (data.name && typeof data.name === 'string') {
            return data.name;
        }
        if (data.title && typeof data.title === 'string') {
            return data.title;
        }
        return null;
    }

    /**
     * Extract artist with priority (see specs/001-core-engine/SPEC.md):
     * 1. artist
     * 2. created_by
     * 3. minter
     * 4. OpenSea-style attributes array with trait_type "Artist"
     */
    static extractArtist(data: Record<string, unknown>): string | null {
        const priorities = ['artist', 'artist_name', 'artistName', 'album_artist', 'albumArtist', 'created_by', 'createdBy', 'minter'];

        for (const key of priorities) {
            if (data[key] && typeof data[key] === 'string') {
                return data[key] as string;
            }
        }

        // Token Traxx-style Enigma wrapper: properties.artist holds either a
        // plain string or { type, description: <value> } — the real value
        // sits in .description. Probed after the flat keys (an explicit
        // named field outranks a generic trait) and before the OpenSea
        // attributes array for the same reason.
        const props = data.properties;
        if (props && typeof props === 'object' && !Array.isArray(props)) {
            const propArtist = (props as Record<string, unknown>).artist;
            if (typeof propArtist === 'string' && propArtist.trim()) {
                return propArtist;
            }
            if (propArtist && typeof propArtist === 'object' && !Array.isArray(propArtist)) {
                const d = (propArtist as Record<string, unknown>).description;
                if (typeof d === 'string' && d.trim()) {
                    return d;
                }
            }
        }

        if (Array.isArray(data.attributes)) {
            const artistAttr = data.attributes.find(
                (attr: { trait_type?: string; value?: unknown }) =>
                    attr.trait_type?.toLowerCase() === 'artist' && attr.value !== undefined
            );
            if (artistAttr && typeof artistAttr.value === 'string') {
                return artistAttr.value;
            }
        }

        return null;
    }

    /**
     * Parse metadata string to JSON object
     * Handles stringified JSON with error handling
     */
    static parseMetadata(metadata: unknown): Record<string, unknown> | null {
        if (!metadata) {
            return null;
        }

        // Already an object
        if (typeof metadata === 'object' && !Array.isArray(metadata)) {
            return metadata as Record<string, unknown>;
        }

        // Try to parse stringified JSON
        if (typeof metadata === 'string') {
            try {
                const parsed = JSON.parse(metadata);
                if (typeof parsed === 'object' && !Array.isArray(parsed)) {
                    return parsed;
                }
            } catch (error) {
                console.warn('Failed to parse metadata:', error);
                return null;
            }
        }

        return null;
    }

    /**
     * Extract genre with support for string or array formats.
     * Sources are checked in priority order; first non-empty wins:
     * - `genre` field as a string
     * - `genre` field as an array (first element)
     * - OpenSea `attributes` array with `trait_type` of "genre" (case-insensitive)
     * - `attributes` as an object keyed by trait name (e.g. `attributes.Genre`)
     * - malformed `attribute ` key (literal trailing space) with `.genre`
     * Stays strict: only fields literally named "genre" are considered
     * (no fallback to `category` or similar).
     */
    static extractGenre(data: Record<string, unknown>): string {
        // Check direct genre field first
        if (typeof data.genre === 'string') {
            return data.genre;
        }

        // Handle array of genres - take first one as primary
        if (Array.isArray(data.genre) && data.genre.length > 0) {
            const firstGenre = data.genre[0];
            return typeof firstGenre === 'string' ? firstGenre : '';
        }

        // Check OpenSea-style attributes for Genre trait
        if (Array.isArray(data.attributes)) {
            const genreAttr = data.attributes.find(
                (attr: { trait_type?: string; value?: unknown }) =>
                    attr.trait_type?.toLowerCase() === 'genre' && attr.value !== undefined
            );
            if (genreAttr) {
                if (typeof genreAttr.value === 'string') {
                    return genreAttr.value;
                }
                if (Array.isArray(genreAttr.value) && genreAttr.value.length > 0) {
                    const firstGenre = genreAttr.value[0];
                    return typeof firstGenre === 'string' ? firstGenre : '';
                }
            }
        }

        // Check object-keyed attributes (e.g. { attributes: { Genre: "House" } })
        if (data.attributes && typeof data.attributes === 'object' && !Array.isArray(data.attributes)) {
            const attrs = data.attributes as Record<string, unknown>;
            for (const key of Object.keys(attrs)) {
                if (key.toLowerCase() === 'genre' && typeof attrs[key] === 'string') {
                    return attrs[key] as string;
                }
            }
        }

        // Check malformed "attribute " key (literal trailing space) present in production data
        const malformed = data['attribute '];
        if (malformed && typeof malformed === 'object' && !Array.isArray(malformed)) {
            const genreField = (malformed as Record<string, unknown>).genre;
            if (typeof genreField === 'string') {
                return genreField;
            }
        }

        return '';
    }

    /**
     * Extract tags from track metadata, normalized to a deduped,
     * lowercased, trimmed string[] with empties removed.
     * Sources (concatenated, then deduped):
     * - `tags` field as an array, or a single comma-separated string
     * - `properties.tags` array (when `properties` is an object)
     * - OpenSea `attributes` array with `trait_type` of "tag"/"tags" (case-insensitive)
     * - `attributes` as an object keyed by trait name (e.g. `attributes.Tags`)
     */
    static extractTags(data: Record<string, unknown>): string[] {
        const collected: unknown[] = [];

        // 1. Direct tags field (array or comma-separated string)
        if (Array.isArray(data.tags)) {
            collected.push(...data.tags);
        } else if (typeof data.tags === 'string') {
            collected.push(...data.tags.split(','));
        }

        // 2. properties.tags
        if (data.properties && typeof data.properties === 'object' && !Array.isArray(data.properties)) {
            const propsTags = (data.properties as Record<string, unknown>).tags;
            if (Array.isArray(propsTags)) {
                collected.push(...propsTags);
            } else if (typeof propsTags === 'string') {
                collected.push(...propsTags.split(','));
            }
        }

        // 3. attributes (array and object forms)
        if (Array.isArray(data.attributes)) {
            for (const attr of data.attributes) {
                if (!attr || typeof attr !== 'object') continue;
                const traitType = (attr as { trait_type?: unknown }).trait_type;
                if (typeof traitType === 'string' && traitType.toLowerCase().match(/^tags?$/)) {
                    const value = (attr as { value?: unknown }).value;
                    if (Array.isArray(value)) {
                        collected.push(...value);
                    } else if (typeof value === 'string') {
                        collected.push(...value.split(','));
                    }
                }
            }
        } else if (data.attributes && typeof data.attributes === 'object') {
            const attrs = data.attributes as Record<string, unknown>;
            for (const key of Object.keys(attrs)) {
                if (key.toLowerCase().match(/^tags?$/)) {
                    const value = attrs[key];
                    if (Array.isArray(value)) {
                        collected.push(...value);
                    } else if (typeof value === 'string') {
                        collected.push(...value.split(','));
                    }
                }
            }
        }

        return MetadataExtractor.normalizeTags(collected);
    }

    /**
     * Extract track description with priority:
     *
     * Flat fields:
     * 1. description (Canonical)
     * 2. track_description / trackDescription (Explicit track-scoped variants)
     * 3. description_text / descriptionText (Text-suffixed variants)
     * 4. desc / blurb (Short-form variants)
     *
     * Then:
     * 5. OpenSea-style attributes array with trait_type "description" (case-insensitive)
     * 6. Deep search fallback — breadth-first walk of nested objects for the
     *    shallowest key matching /description/i (catches properties.description
     *    and any other nested home for the field). Arrays are skipped: items
     *    inside arrays (stems, mixes, attribute entries) carry their own scoped
     *    descriptions, not the track's.
     */
    static extractDescription(data: Record<string, unknown>): string | null {
        const priorities = ['description', 'track_description', 'trackDescription', 'description_text', 'descriptionText', 'desc', 'blurb'];

        for (const key of priorities) {
            if (data[key] && typeof data[key] === 'string') {
                return data[key];
            }
        }

        if (Array.isArray(data.attributes)) {
            const descAttr = data.attributes.find(
                (attr: { trait_type?: string; value?: unknown }) =>
                    attr.trait_type?.toLowerCase() === 'description' && typeof attr.value === 'string'
            );
            if (descAttr && typeof descAttr.value === 'string') {
                return descAttr.value;
            }
        }

        return MetadataExtractor.deepFindString(data, /description/i);
    }

    /**
     * Extract album description — one of the bonus flavors. Priority:
     *
     * Flat fields:
     * 1. album_description (Canonical)
     * 2. albumDescription (camelCase variant)
     *
     * Nested object fields (only when `album` is an object — it is just as
     * often a plain name string, which yields nothing here):
     * 3. Deep search scoped to the album object — catches album.description,
     *    album.liner_notes, album.notes and friends without ever misattributing
     *    the track's own description to the album.
     */
    static extractAlbumDescription(data: Record<string, unknown>): string | null {
        const priorities = ['album_description', 'albumDescription'];

        for (const key of priorities) {
            if (data[key] && typeof data[key] === 'string') {
                return data[key];
            }
        }

        const album = data.album;
        if (album && typeof album === 'object' && !Array.isArray(album)) {
            return MetadataExtractor.deepFindString(album as Record<string, unknown>, /description|liner|notes/i);
        }

        return null;
    }

    /**
     * Extract artist description — one of the bonus flavors. Priority:
     *
     * Flat fields:
     * 1. artist_description (Canonical)
     * 2. artistDescription (camelCase variant)
     * 3. artist_bio / artistBio (Bio variants)
     *
     * Nested object fields (only when `artist` is an object — it is just as
     * often a plain name string, which yields nothing here):
     * 4. Deep search scoped to the artist object — catches artist.description,
     *    artist.bio, artist.about and friends without ever misattributing the
     *    track's own description to the artist.
     */
    static extractArtistDescription(data: Record<string, unknown>): string | null {
        const priorities = ['artist_description', 'artistDescription', 'artist_bio', 'artistBio'];

        for (const key of priorities) {
            if (data[key] && typeof data[key] === 'string') {
                return data[key];
            }
        }

        // OpenSea-style attributes — the corpus carries real artist bios as
        // an `artist_bio` trait (field list, 105,997 tracks, 2026-07-02).
        const attributes = MetadataExtractor.convertAttributes(data.attributes);
        if (attributes) {
            for (const key of ['artist_bio', 'artistBio', 'artist_description', 'artistDescription', 'bio', 'about']) {
                const value = attributes[key.toLowerCase()];
                if (typeof value === 'string' && value.trim()) return value;
            }
        }

        const artist = data.artist;
        if (artist && typeof artist === 'object' && !Array.isArray(artist)) {
            return MetadataExtractor.deepFindString(artist as Record<string, unknown>, /description|bio|about/i);
        }

        return null;
    }

    /**
     * Social-link keys the profile flavors may use — the Contract Wizard's
     * contract-profile vocabulary plus the platform extras music metadata
     * carries. The array order is the display order callers should keep.
     */
    static readonly SOCIAL_KEYS = [
        'website', 'x', 'twitter', 'instagram', 'discord', 'opensea',
        'spotify', 'soundcloud', 'bandcamp', 'tidal',
        'github', 'gitbook', 'mirror', 'youtube', 'facebook', 'twitch',
        'external_url', 'external_link',
    ] as const;

    /**
     * Normalizes one raw social value for a vocabulary key: x/twitter folds
     * @handles and profile URLs into a profile URL, everything else must be
     * an http(s) URL. Null when the value is not social-shaped.
     */
    private static normalizeSocialValue(key: string, raw: unknown): { key: string; url: string } | null {
        if (typeof raw !== 'string') return null;
        const value = raw.trim();
        if (!value) return null;
        const lower = key.toLowerCase();
        if (lower === 'x' || lower === 'twitter') {
            const handle = value
                .replace(/^@/, '')
                .replace(/^https?:\/\/(www\.)?(twitter\.com|x\.com)\//i, '')
                .replace(/\/.*$/, '');
            return handle ? { key: 'x', url: `https://x.com/${handle}` } : null;
        }
        if (/^https?:\/\//i.test(value)) return { key: lower, url: value };
        return null;
    }

    /**
     * Extract artist social links. Priority:
     *
     * Flat fields:
     * 1. artist_socials / artistSocials (platform → URL maps)
     * 2. Single vocabulary keys with an artist prefix (artist_website,
     *    artistTwitter, …)
     *
     * Attributes (OpenSea shape): trait keys matching the vocabulary,
     * case-insensitive ('Twitter': '@handle', 'Website': 'https://…').
     *
     * Nested object fields (only when `artist` is an object):
     * 3. Breadth-first collect scoped to the artist object — every
     *    vocabulary-keyed string (artist.website, artist.socials.twitter,
     *    artist.links.instagram), shallowest occurrence winning per key.
     *
     * website / external_url / external_link share one website slot (first
     * defined wins), so a profile never shows three generic link chips.
     * Returns null when nothing social-shaped exists — mirrors
     * extractArtistImageUrl's never-guess contract: no track artwork, no
     * invented links.
     */
    static extractArtistSocials(data: Record<string, unknown>): Record<string, string> | null {
        const out: Record<string, string> = {};
        const put = (key: string, raw: unknown): void => {
            const norm = MetadataExtractor.normalizeSocialValue(key, raw);
            if (!norm) return;
            // First defined wins per key — including the website slot the
            // external_url/external_link aliases fold into (handled by the
            // normalizer landing them on those keys).
            if (norm.key === 'external_url' || norm.key === 'external_link') {
                if (!out.website) out.website = norm.url;
                return;
            }
            if (!out[norm.key]) out[norm.key] = norm.url;
        };

        // 1. Flat artist-socials maps.
        for (const key of ['artist_socials', 'artistSocials', 'artist_links', 'artistLinks']) {
            const value = data[key];
            if (value && typeof value === 'object' && !Array.isArray(value)) {
                for (const [k, v] of Object.entries(value as Record<string, unknown>)) put(k, v);
            }
        }

        // 2. Artist-prefixed single fields at the top level. The corpus
        // carries two real ones — `artist_external_url` and `artist_link`
        // (field list, 105,997 tracks) — both single URLs for the website
        // slot; the vocabulary remainder covers any future spelling.
        const vocab = new Set<string>(MetadataExtractor.SOCIAL_KEYS);
        for (const key of Object.keys(data)) {
            const match = key.toLowerCase().match(/^artist[_-]?([a-z_]+)$/);
            if (!match) continue;
            const rest = match[1];
            if (rest === 'link' || rest === 'url' || rest === 'homepage') {
                put('website', data[key]);
            } else if (vocab.has(rest)) {
                put(rest, data[key]);
            }
        }

        // 3. OpenSea-style attributes.
        const attributes = MetadataExtractor.convertAttributes(data.attributes);
        if (attributes) {
            for (const [key, value] of Object.entries(attributes)) {
                const lower = key.toLowerCase();
                if (vocab.has(lower)) put(lower, value);
            }
        }

        // 4. The artist object, breadth-first — every vocabulary-keyed
        // string it contains, shallowest occurrence winning per key.
        const artist = data.artist;
        if (artist && typeof artist === 'object' && !Array.isArray(artist)) {
            const seen = new Set<object>();
            const queue: Array<{ node: Record<string, unknown>; depth: number }> = [{ node: artist as Record<string, unknown>, depth: 0 }];
            while (queue.length > 0) {
                const { node, depth } = queue.shift()!;
                for (const key of Object.keys(node)) {
                    const lower = key.toLowerCase();
                    if (vocab.has(lower) && out[lower === 'external_url' || lower === 'external_link' ? 'website' : lower] === undefined) {
                        put(lower, node[key]);
                    }
                }
                if (depth >= 5) continue;
                for (const key of Object.keys(node)) {
                    const value = node[key];
                    if (value && typeof value === 'object' && !Array.isArray(value) && !seen.has(value)) {
                        seen.add(value);
                        queue.push({ node: value as Record<string, unknown>, depth: depth + 1 });
                    }
                }
            }
        }

        return Object.keys(out).length > 0 ? out : null;
    }

    /**
     * Extract the ALBUM NAME. Priority:
     *
     * Flat fields:
     * 1. album (Canonical)
     * 2. albumTitle (camelCase variant — corpus field)
     * 3. album_name (snake-case variant)
     * 4. exact-key case-insensitive scan (Album)
     *
     * OpenSea attributes:
     * 5. trait keys matching /album/i ('Album': 'Boi Womyn Man Gyrl' — the
     *    wizard shape where the flat field is absent)
     *
     * Nested object fields:
     * 6. deep search scoped to the `album` object when it is an object
     *    (album.title / album.name)
     * 7. deep search scoped to the `project` object when it looks like a
     *    record (carries artwork or a type) — the wizard LP shape puts the
     *    album title on project.title. The artwork/type guard keeps
     *    single-edition projects (whose project.title is the track name)
     *    out of the chain.
     */
    static extractAlbum(data: Record<string, unknown>): string | null {
        const priorities = ['album', 'albumTitle', 'album_name'];

        for (const key of priorities) {
            if (data[key] && typeof data[key] === 'string') {
                return data[key];
            }
        }

        for (const key of Object.keys(data)) {
            if (key.toLowerCase() === 'album' && typeof data[key] === 'string') {
                return data[key];
            }
        }

        const attributes = MetadataExtractor.convertAttributes(data.attributes);
        if (attributes) {
            for (const [key, value] of Object.entries(attributes)) {
                if (/album/i.test(key) && typeof value === 'string' && value.trim()) return value;
            }
        }

        const album = data.album;
        if (album && typeof album === 'object' && !Array.isArray(album)) {
            const found = MetadataExtractor.deepFindString(album as Record<string, unknown>, /title|name/i);
            if (found) return found;
        }

        const project = data.project;
        if (project && typeof project === 'object' && !Array.isArray(project)) {
            const rec = project as Record<string, unknown>;
            // A record-shaped project: wizard LP/EP metadata carries the
            // cover (artwork) or the release type. Bare title-only projects
            // are excluded — their title is the track's own.
            if (rec.artwork || rec.type) {
                const found = MetadataExtractor.deepFindString(rec, /^title$|^name$/i);
                if (found) return found;
            }
        }

        return null;
    }

    /**
     * Breadth-first search for the shallowest string value whose key matches
     * the given pattern. First match in breadth order wins: shallowest level,
     * then key order. Objects are descended (arrays skipped), depth-capped so
     * pathological metadata blobs stay cheap.
     */
    private static deepFindString(data: Record<string, unknown>, keyPattern: RegExp, maxDepth = 5): string | null {
        const seen = new Set<object>();
        const queue: Array<{ node: Record<string, unknown>; depth: number }> = [{ node: data, depth: 0 }];

        while (queue.length > 0) {
            const { node, depth } = queue.shift()!;

            for (const key of Object.keys(node)) {
                const value = node[key];
                if (typeof value === 'string' && value && keyPattern.test(key)) {
                    return value;
                }
            }

            if (depth >= maxDepth) continue;
            for (const key of Object.keys(node)) {
                const value = node[key];
                if (value && typeof value === 'object' && !Array.isArray(value) && !seen.has(value)) {
                    seen.add(value);
                    queue.push({ node: value as Record<string, unknown>, depth: depth + 1 });
                }
            }
        }

        return null;
    }

    /**
     * Normalize a list of raw tag values into a deduped, lowercased,
     * trimmed string[] with empties removed.
     */
    private static normalizeTags(values: unknown[]): string[] {
        const set = new Set<string>();
        for (const v of values) {
            if (v === null || v === undefined) continue;
            const s = String(v).trim().toLowerCase();
            if (s) set.add(s);
        }
        return Array.from(set);
    }


    static convertAttributes(attributes: unknown): Record<string, string | number> | null {
        if (!Array.isArray(attributes)) {
            return null;
        }

        const result: Record<string, string | number> = {};
        for (const attr of attributes) {
            if (attr.trait_type && attr.value !== undefined) {
                result[attr.trait_type] = attr.value;
            }
        }

        return Object.keys(result).length > 0 ? result : null;
    }

    /**
     * Safely extract a URI string from a nested object path.
     * e.g. extractNestedUri(data, 'project', 'artwork', 'uri') => data.project.artwork.uri
     */
    private static extractNestedUri(data: Record<string, unknown>, ...path: string[]): string | null {
        let current: unknown = data;
        for (const key of path) {
            if (current && typeof current === 'object' && !Array.isArray(current)) {
                current = (current as Record<string, unknown>)[key];
            } else {
                return null;
            }
        }
        return typeof current === 'string' ? current : null;
    }
}
