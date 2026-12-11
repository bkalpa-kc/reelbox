# Reelbox Source API

A small Node.js backend for discovering and normalizing authorized video sources.
The first adapter searches Internet Archive for items carrying selected public-domain
or Creative Commons license metadata. It does not scrape third-party streaming sites
or bypass DRM, access controls, or expiring playback protections.

## Requirements

- Node.js 20+
- npm

## Run locally

```bash
npm install
cp .env.example .env
npm run dev
```

By default the API listens on `http://localhost:3000`.

Check health:

```bash
curl http://localhost:3000/health
```

Search sources:

```bash
curl "http://localhost:3000/api/sources/search?q=big%20buck%20bunny"
```

## API

`GET /api/sources/search?q=<title>`

Returns normalized source records:

```json
{
  "success": true,
  "query": "big buck bunny",
  "count": 1,
  "sources": [
    {
      "provider": "Internet Archive",
      "type": "file",
      "playbackUrl": "https://archive.org/download/...",
      "licenseUrl": "https://creativecommons.org/..."
    }
  ]
}
```

The example response is illustrative. Results depend on provider availability and
license metadata. A license label is not a substitute for checking the specific
item's rights, attribution requirements, territory, or permitted use.

## Important product limitation

TMDB IDs identify movies; they do not map automatically to playable URLs.
This initial version searches by title and is intended to prove the provider-adapter
pipeline with rights-cleared archival material. Commercial-film playback requires
a provider that has licensed the content and explicitly offers playback integration
for your use case. JustWatch-style availability data is not a stream URL.

## Frontend integration

From the Reelbox frontend:

```js
const response = await fetch(
  `http://localhost:3000/api/sources/search?q=${encodeURIComponent(movieTitle)}`
);
const data = await response.json();

if (data.success) {
  console.log(data.sources);
}
```

For local development with VS Code Live Server, set `FRONTEND_ORIGIN` in `.env`
to the exact origin shown in the browser address bar (commonly
`http://127.0.0.1:5500` or `http://localhost:5500`).
