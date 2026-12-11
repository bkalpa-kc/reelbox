// Netlify Function: proxies a fixed set of TMDB endpoints so the API key stays server-side.
// Set TMDB_API_KEY in Netlify → Site configuration → Environment variables.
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

const json = (statusCode, body) => ({
  statusCode,
  headers: { "Content-Type": "application/json" },
  body: JSON.stringify(body)
});

exports.handler = async (event) => {
  const key = process.env.TMDB_API_KEY;
  if (!key) return json(500, { success: false, error: "TMDB_API_KEY is not set in Netlify environment variables" });

  // Works whether the URL is /api/tmdb/... (via redirect) or /.netlify/functions/tmdb/...
  const path = event.path.replace(/^\/(\.netlify\/functions|api)\/tmdb\/?/, "");
  if (!ALLOWED.some((rule) => rule.test(path))) {
    return json(404, { success: false, error: "Endpoint not allowed" });
  }

  const url = new URL(path, TMDB_BASE);
  for (const [name, value] of Object.entries(event.queryStringParameters || {})) {
    if (name !== "api_key") url.searchParams.set(name, value);
  }
  url.searchParams.set("api_key", key);

  try {
    const upstream = await fetch(url, { signal: AbortSignal.timeout(9000) });
    return {
      statusCode: upstream.status,
      headers: { "Content-Type": "application/json", "Cache-Control": "public, max-age=300" },
      body: await upstream.text()
    };
  } catch (err) {
    return json(502, { success: false, error: "TMDB request failed" });
  }
};
