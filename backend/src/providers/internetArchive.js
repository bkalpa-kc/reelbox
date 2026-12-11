const SEARCH_ENDPOINT = "https://archive.org/advancedsearch.php";
const METADATA_ENDPOINT = "https://archive.org/metadata/";

// Restrict automatic results to clearly identified public-domain or
// Creative Commons licenses. Always display the license for user review.
function isAllowedLicense(licenseUrl = "") {
  const value = String(licenseUrl).toLowerCase();

  return (
    value.includes("creativecommons.org/publicdomain/zero/1.0") ||
    value.includes("creativecommons.org/licenses/by/") ||
    value.includes("creativecommons.org/licenses/by-sa/")
  );
}

function isPlayableFile(file) {
  if (!file || file.source === "metadata") return false;
  const name = String(file.name || "").toLowerCase();
  return /\.(mp4|webm|ogv|m4v)$/i.test(name);
}

async function fetchJson(url) {
  const response = await fetch(url, {
    headers: { "User-Agent": "ReelboxSourceAPI/1.0" },
    signal: AbortSignal.timeout(12000)
  });

  if (!response.ok) {
    throw new Error(`Archive provider returned HTTP ${response.status}`);
  }
  return response.json();
}

export async function searchInternetArchive(query) {
  const searchUrl = new URL(SEARCH_ENDPOINT);
  searchUrl.searchParams.set(
    "q",
    `(${query.replace(/[():"]/g, " " )}) AND mediatype:movies`
  );
  searchUrl.searchParams.set("fl[]", "identifier,title,year,licenseurl,creator,description");
  searchUrl.searchParams.set("rows", "12");
  searchUrl.searchParams.set("page", "1");
  searchUrl.searchParams.set("output", "json");

  const searchData = await fetchJson(searchUrl);
  const docs = searchData?.response?.docs || [];

  const candidates = docs
    .filter(item => item.identifier && isAllowedLicense(item.licenseurl))
    .slice(0, 8);

  const detailed = await Promise.allSettled(
    candidates.map(async item => {
      const metadata = await fetchJson(
        `${METADATA_ENDPOINT}${encodeURIComponent(item.identifier)}`
      );

      const files = (metadata.files || []).filter(isPlayableFile);
      if (!files.length) return null;

      const file = files.sort((a, b) =>
        Number(b.size || 0) - Number(a.size || 0)
      )[0];

      const downloadUrl =
        `https://archive.org/download/${encodeURIComponent(item.identifier)}/` +
        file.name.split("/").map(encodeURIComponent).join("/");

      return {
        id: `archive:${item.identifier}:${file.name}`,
        provider: "Internet Archive",
        providerId: item.identifier,
        title: item.title || item.identifier,
        year: item.year || null,
        creator: item.creator || null,
        type: "file",
        mimeType: file.format || null,
        playbackUrl: downloadUrl,
        thumbnailUrl: `https://archive.org/services/img/${encodeURIComponent(item.identifier)}`,
        licenseUrl: item.licenseurl,
        rightsNote: "License metadata is shown for review. Confirm the item’s rights and license terms before public use."
      };
    })
  );

  return detailed
    .filter(result => result.status === "fulfilled" && result.value)
    .map(result => result.value);
}
