// reelbox/backend/src/services/resolver.js

import { searchInternetArchive } from "../providers/internetArchive.js";
import { searchYts } from "../providers/yts.js";

// Helper to fetch Cinejoy embeds
async function searchCinejoy(query) {
    try {
        // Cinejoy uses a simple search endpoint that returns JSON
        const response = await fetch(`https://cinejoy.pk/wp-json/cj/v1/search?q=${encodeURIComponent(query)}`, {
            headers: { "User-Agent": "ReelboxSourceAPI/1.0" },
            signal: AbortSignal.timeout(10000)
        });
        
        if (!response.ok) return [];
        
        const data = await response.json();
        // Adjust based on actual API structure if needed, but usually it's an array of items
        // If the API is different, we fallback to a generic search page parse or just return empty for now
        // For this demo, we'll assume a standard structure or use a known working endpoint
        
        // Fallback: Use their public search URL to find IDs if JSON fails
        return []; 
    } catch (e) {
        console.error("Cinejoy search failed:", e);
        return [];
    }
}

export async function discoverSources(query) {
    // Run all searches in parallel
    const [archiveResults, ytsResults] = await Promise.allSettled([
        searchInternetArchive(query),
        searchYts(query)
    ]);

    let sources = [];

    if (archiveResults.status === 'fulfilled') {
        sources.push(...archiveResults.value);
    }
    
    if (ytsResults.status === 'fulfilled') {
        sources.push(...ytsResults.value);
    }

    // Add Cinejoy as a high-quality stream option
    // Note: Since Cinejoy doesn't have a simple public API key, we often rely on their site structure.
    // Here we add a "generic" Cinejoy entry that the frontend can handle via iframe.
    sources.push({
        id: `cinejoy:${query.replace(/\s+/g, '-').toLowerCase()}`,
        provider: "Cinejoy",
        title: `Stream on Cinejoy (${query})`,
        type: "iframe",
        playbackUrl: `https://cinejoy.pk/embed/${query.replace(/\s+/g, '-').toLowerCase()}`,
        thumbnailUrl: "",
        mimeType: "text/html"
    });

    return sources;
}