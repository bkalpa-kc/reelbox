// Proxies a fixed set of TMDB endpoints so the API key stays on the server.
import { Router } from "express";

const router = Router();
const TMDB_BASE = "https://api.themoviedb.org/3/";

const ALLOWED = [
  /^trending\/(movie|tv)\/week$/,
  /^discover\/(movie|tv)$/,
  /^genre\/(movie|tv)\/list$/,
  /^search\/(movie|tv)$/,
  /^(movie|tv)\/\d+$/,
  /^(movie|tv)\/\d+\/watch\/providers$/,
  /^(movie|tv)\/\d+\/videos$/,
  /^tv\/\d+\/season\/\d+\/videos$/
];

router.get("/*", async (req, res, next) => {
  try {
    const key = process.env.TMDB_API_KEY;
    if (!key) {
      return res.status(500).json({ success: false, error: "TMDB_API_KEY is not set in backend/.env" });
    }

    const path = req.params[0];
    if (!ALLOWED.some(rule => rule.test(path))) {
      return res.status(404).json({ success: false, error: "Endpoint not allowed" });
    }

    const url = new URL(path, TMDB_BASE);
    for (const [name, value] of Object.entries(req.query)) {
      if (name !== "api_key" && typeof value === "string") url.searchParams.set(name, value);
    }
    url.searchParams.set("api_key", key);

    const upstream = await fetch(url, { signal: AbortSignal.timeout(12000) });
    res.status(upstream.status).json(await upstream.json());
  } catch (error) {
    next(error);
  }
});

export default router;
