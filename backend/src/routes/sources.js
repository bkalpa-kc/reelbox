// backend/src/routes/sources.js

import { Router } from "express";
import { discoverSources } from "../services/resolver.js";

const router = Router();

// GET /api/sources/search?q=...&tmdbId=...&type=movie|tv&season=1&episode=1
router.get("/search", async (req, res, next) => {
    try {
        const q = String(req.query.q || "").trim();
        const tmdbId = Number.isInteger(Number(req.query.tmdbId)) && Number(req.query.tmdbId) > 0 ? Number(req.query.tmdbId) : null;
        const type = String(req.query.type || "movie");
        const season = req.query.season ? Number(req.query.season) : null;
        const episode = req.query.episode ? Number(req.query.episode) : null;

        if (q.length < 2 && !tmdbId) {
            return res.status(400).json({
                success: false,
                error: "Search query or TMDB ID is required."
            });
        }

        const sources = await discoverSources(q);

        res.json({
            success: true,
            query: q,
            count: sources.length,
            sources
        });
    } catch (error) {
        next(error);
    }
});

export default router;