// Build pertama melalui Cloudflare Git Integration
const SUPABASE_URL = "https://aghckttcvfxhkpkbqcfk.supabase.co";
const SUPABASE_KEY = "sb_publishable_0NhCzPSShbND5Qy2QYjY7A_Fc-Ew3ye";
const SITE_URL = "https://olannr.github.io/majalah-politik-makassar/";

const MONTHS = {
  januari: "Januari",
  februari: "Februari",
  maret: "Maret",
  april: "April",
  mei: "Mei",
  juni: "Juni",
  juli: "Juli",
  agustus: "Agustus",
  september: "September",
  oktober: "Oktober",
  november: "November",
  desember: "Desember"
};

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

  const month = MONTHS[match[1].toLowerCase()];
  if (!month) return null;

  const endpoint = new URL(SUPABASE_URL + "/rest/v1/magazines");

  endpoint.searchParams.set(
    "select",
    "id,title,month,year,description,cover_path,status"
  );
  endpoint.searchParams.set("month", "eq." + month);
  endpoint.searchParams.set("year", "eq." + Number(match[2]));
  endpoint.searchParams.set("status", "eq.published");
  endpoint.searchParams.set("limit", "1");

  const response = await fetch(endpoint, {
  headers: {
    apikey: SUPABASE_KEY,
  }
});

  if (!response.ok) {
  const errorText = await response.text();
  throw new Error(
    "Database error " + response.status + ": " + errorText
  );
  }

  const rows = await response.json();
  return rows[0] || null;
}

function renderPage(magazine, shareUrl) {
  const title =
    magazine.title + " | " +
    magazine.month + " " + magazine.year;

  const description = magazine.description ||
    "Baca " + title +
    " melalui E-Majalah Politik Makassar.";

  const image = storageUrl(
    "magazine-covers",
    magazine.cover_path
  );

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
${image ? `<meta property="og:image" content="${i}">` : ""}

<meta name="twitter:card" content="summary_large_image">
<meta name="twitter:title" content="${t}">
<meta name="twitter:description" content="${d}">
${image ? `<meta name="twitter:image" content="${i}">` : ""}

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

    const slug = decodeURIComponent(
      url.pathname.replace(/^\/+|\/+$/g, "")
    );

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
