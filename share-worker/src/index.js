// Build pertama melalui Cloudflare Git Integration
const SUPABASE_URL = "https://aghckttcvfxhkpkbqcfk.supabase.co";
const SUPABASE_KEY = "sb_publishable_0NhCzPSShbND5Qy2QYjY7A_Fc-Ew3ye";
const SITE_URL = "https://poldagri-mks.github.io/majalah-politik-makassar/";

const MONTHS = {
  januari: 1, january: 1, jan: 1,
  februari: 2, february: 2, feb: 2,
  maret: 3, march: 3, mar: 3,
  april: 4, apr: 4,
  mei: 5, may: 5,
  juni: 6, june: 6, jun: 6,
  juli: 7, july: 7, jul: 7,
  agustus: 8, august: 8, agu: 8, aug: 8,
  september: 9, sep: 9,
  oktober: 10, october: 10, okt: 10, oct: 10,
  november: 11, nov: 11,
  desember: 12, december: 12, des: 12, dec: 12
};

function normalizeMonth(value) {
  const key = String(value || "").trim().toLowerCase();
  return MONTHS[key] || null;
}

function escapeHtml(value) {
  return String(value || "").replace(/[&<>"']/g, c => ({
    "&": "&amp;",
    "<": "&lt;",
    ">": "&gt;",
    '"': "&quot;",
    "'": "&#39;"
  })[c]);
}

function storageUrl(bucket, path) {
  if (!path) return "";
  return SUPABASE_URL +
    "/storage/v1/object/public/" + bucket + "/" +
    path.split("/").map(encodeURIComponent).join("/");
}

async function getMagazine(slug) {
  const match = slug.match(/^([a-z]+)-(20\d{2})$/i);
  if (!match) return null;

  const requestedMonth = normalizeMonth(match[1]);
  const requestedYear = Number(match[2]);
  if (!requestedMonth) return null;

  const endpoint = new URL(SUPABASE_URL + "/rest/v1/magazines");
  endpoint.searchParams.set(
    "select",
    "id,title,month,year,description,cover_path,status"
  );
  endpoint.searchParams.set("status", "eq.published");
  endpoint.searchParams.set("year", "eq." + requestedYear);
  endpoint.searchParams.set("limit", "100");

  const response = await fetch(endpoint, {
    headers: { apikey: SUPABASE_KEY }
  });

  if (!response.ok) {
    const errorText = await response.text();
    throw new Error(
      "Database error " + response.status + ": " + errorText
    );
  }

  const rows = await response.json();
  return rows.find(row =>
    normalizeMonth(row.month) === requestedMonth &&
    Number(row.year) === requestedYear
  ) || null;
}

function renderPage(magazine, shareUrl) {
  const title =
    magazine.title + " | " +
    magazine.month + " " + magazine.year;

  const description = magazine.description ||
    "Baca " + title +
    " melalui E-Majalah Politik Makassar.";

  // Point social preview metadata directly to the public Supabase
  // Storage image URL, which provides the original image response.
  const imageBase = storageUrl(
    "magazine-covers",
    magazine.cover_path
  );
  // Version the image URL so social crawlers can refresh previously cached previews.
  const image = imageBase
    ? imageBase + "?v=" + encodeURIComponent(magazine.id)
    : "";

  const readerUrl = SITE_URL +
    "reader.html?id=" + encodeURIComponent(magazine.id);

  const t = escapeHtml(title);
  const d = escapeHtml(description);
  const i = escapeHtml(image);
  const u = escapeHtml(shareUrl);
  const r = escapeHtml(readerUrl);

  const html = `<!doctype html>
<html lang="id">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width,initial-scale=1">

<title>${t}</title>
<meta name="description" content="${d}">

<meta property="og:type" content="article">
<meta property="og:site_name" content="E-Majalah Politik Makassar">
<meta property="og:title" content="${t}">
<meta property="og:description" content="${d}">
<meta property="og:url" content="${u}">
${image ? `<meta property="og:image" content="${i}">\n<meta property="og:image:secure_url" content="${i}">\n<meta property="og:image:alt" content="Sampul ${t}">` : ""}

<meta name="twitter:card" content="summary_large_image">
<meta name="twitter:title" content="${t}">
<meta name="twitter:description" content="${d}">
${image ? `<meta name="twitter:image" content="${i}">\n<meta name="twitter:image:alt" content="Sampul ${t}">` : ""}

<meta name="theme-color" content="#701D32">

<style>
body {
  font-family: Arial, sans-serif;
  background: #f6f3f4;
  color: #332b2e;
  margin: 0;
  padding: 24px 14px;
}
main {
  max-width: 540px;
  margin: 24px auto;
  background: white;
  border-radius: 14px;
  padding: 20px;
  text-align: center;
}
img {
  width: 100%;
  max-height: 460px;
  object-fit: contain;
  border-radius: 8px;
}
h1 {
  font-size: 22px;
  color: #701D32;
}
p {
  font-size: 15px;
  line-height: 1.65;
}
a {
  display: inline-block;
  margin-top: 12px;
  padding: 13px 22px;
  background: #701D32;
  color: white;
  text-decoration: none;
  border-radius: 7px;
}
small {
  display: block;
  margin-top: 18px;
  color: #888;
}
</style>
</head>
<body>
<main>
${image ? `<img src="${i}" alt="Sampul majalah">` : ""}
<h1>${t}</h1>
<p>${d}</p>
<a href="${r}">Baca Majalah</a>
<small>Isu Politik Lokal Makassar Ada di Sini</small>
</main>
</body>
</html>`;

  return new Response(html, {
    headers: {
      "content-type": "text/html; charset=utf-8",
      "cache-control": "public, max-age=300"
    }
  });
}

export default {
  async fetch(request) {
    const url = new URL(request.url);

    if (url.pathname === "/" || url.pathname === "/health") {
      return new Response(
        "Layanan E-Majalah Politik Makassar aktif."
      );
    }

    // Temporary diagnostic route: inspect metadata image URL and origin response.
    if (url.pathname.startsWith("/debug/")) {
      const debugSlug = decodeURIComponent(
        url.pathname.slice("/debug/".length).replace(/\/+$/, "")
      );
      const debugMagazine = await getMagazine(debugSlug);

      if (!debugMagazine) {
        return Response.json({ ok: false, error: "Edisi tidak ditemukan." }, { status: 404 });
      }

      const debugImageUrl = storageUrl("magazine-covers", debugMagazine.cover_path);
      const debugResponse = await fetch(debugImageUrl);
      return Response.json({
        ok: debugResponse.ok,
        title: debugMagazine.title,
        month: debugMagazine.month,
        year: debugMagazine.year,
        cover_path: debugMagazine.cover_path,
        og_image: debugImageUrl,
        image_status: debugResponse.status,
        image_content_type: debugResponse.headers.get("content-type"),
        image_content_length: debugResponse.headers.get("content-length"),
        image_cache_control: debugResponse.headers.get("cache-control")
      }, {
        headers: { "content-type": "application/json; charset=utf-8", "cache-control": "no-store" }
      });
    }

    // Match cover routes directly from the original URL path.
    // This avoids path-normalization issues in image requests.
    if (url.pathname.startsWith("/cover/")) {
      const coverSlug = decodeURIComponent(
        url.pathname.slice("/cover/".length).replace(/\/+$/, "")
      );
      const coverMagazine = await getMagazine(coverSlug);

      if (!coverMagazine || !coverMagazine.cover_path) {
        return new Response("Sampul tidak ditemukan.", { status: 404 });
      }

      const sourceUrl = storageUrl("magazine-covers", coverMagazine.cover_path);
      const coverResponse = await fetch(sourceUrl);

      if (!coverResponse.ok) {
        return new Response("Gagal mengambil gambar sampul.", {
          status: coverResponse.status
        });
      }

      const contentType = coverResponse.headers.get("content-type") || "application/octet-stream";
      if (!contentType.toLowerCase().startsWith("image/")) {
        return new Response("Berkas sampul bukan gambar.", { status: 415 });
      }

      return new Response(coverResponse.body, {
        headers: {
          "content-type": contentType,
          "cache-control": "public, max-age=86400, s-maxage=86400",
          "x-content-type-options": "nosniff"
        }
      });
    }

    const slug = decodeURIComponent(url.pathname.replace(/^\/+|\/+$/g, ""));

    if (!slug || slug.includes("/")) {
      return new Response("Tautan tidak valid.", {
        status: 404
      });
    }

    try {
      const magazine = await getMagazine(slug);

      if (!magazine) {
        return new Response(
          "Edisi majalah tidak ditemukan atau belum diterbitkan.",
          { status: 404 }
        );
      }

      return renderPage(magazine, url.href);

    } catch (error) {
  return new Response(
    "Gagal memuat informasi majalah: " + error.message,
    { status: 502 }
  );
    }
  }
};
