// backend/src/providers/vidsrc.js

export function getVidSrcUrl(tmdbId, type = 'movie', season = null, episode = null) {
    let baseUrl = '';

    if (type === 'movie') {
        baseUrl = `https://vidsrc.to/embed/movie/${tmdbId}`;
    } else if (type === 'tv') {
        if (season && episode) {
            baseUrl = `https://vidsrc.to/embed/tv/${tmdbId}/${season}/${episode}`;
        } else if (season) {
            baseUrl = `https://vidsrc.to/embed/tv/${tmdbId}/${season}`;
        } else {
            baseUrl = `https://vidsrc.to/embed/tv/${tmdbId}`;
        }
    }
    return baseUrl;
}

export async function searchVidSrc(tmdbId, type = 'movie', season = null, episode = null) {
    const playbackUrl = getVidSrcUrl(tmdbId, type, season, episode);

    return [{
        id: `vidsrc:${tmdbId}`,
        provider: 'VidSrc',
        title: `Stream via VidSrc (${type})`,
        type: 'iframe', // CRITICAL: Tells frontend to use <iframe>
        mimeType: 'text/html',
        playbackUrl: playbackUrl,
        thumbnailUrl: '' // You might want to fetch this from TMDB later
    }];
}