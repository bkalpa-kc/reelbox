// backend/src/providers/yts.js

const YTS_BASE = "https://yts.mx/api/v2";

export async function searchYts(query) {
    // YTS API requires a query term
    const url = `${YTS_BASE}/list_movies.json?query_term=${encodeURIComponent(query)}&limit=5`;
    
    try {
        const response = await fetch(url, {
            headers: { "User-Agent": "ReelboxSourceAPI/1.0" },
            signal: AbortSignal.timeout(10000)
        });
        
        if (!response.ok) throw new Error(`YTS API error: ${response.status}`);
        
        const data = await response.json();
        const movies = data.data?.movies || [];

        return movies.map(movie => {
            // Prefer 1080p, then 720p, then best available
            let torrent = movie.torrents.find(t => t.quality === "1080p");
            if (!torrent) torrent = movie.torrents.find(t => t.quality === "720p");
            if (!torrent && movie.torrents.length > 0) torrent = movie.torrents[0];

            if (!torrent) return null;

            return {
                id: `yts:${movie.id}`,
                provider: 'YTS',
                title: movie.title_english || movie.title,
                year: movie.year,
                type: 'file', // <--- CRITICAL: Tells frontend this is a direct video file
                mimeType: 'video/mp4',
                playbackUrl: torrent.url, // Direct .mp4 link
                thumbnailUrl: movie.medium_cover_image,
                seeds: torrent.seeds,
                fileSize: torrent.size
            };
        }).filter(Boolean); // Remove any nulls (items without torrents)
    } catch (error) {
        console.error("YTS Search failed:", error);
        return [];
    }
}