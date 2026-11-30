const SUPABASE_URL = "https://aghckttcvfxhkpkbqcfk.supabase.co";
const SUPABASE_ANON_KEY = "sb_publishable_0NhCzPSShbND5Qy2QYj7A_Fc-Ew3ye";
// Legacy anon JWT digunakan sebagai Authorization bearer; publishable key tetap pada apikey.
const SUPABASE_ANON_JWT = "eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6ImFnaGNrdHRjdmZ4aGtwa2JxY2ZrIiwicm9sZSI6ImFub24iLCJpYXQiOjE3OTU5NDE4MzEsImV4cCI6MjExMTUxNzgzMX0.me7L6PE6-BonISpkOP3xriPO7rx3fgR8VEAaFxALSr8";

function escapeHtml(value = "") {
  return String(value).replace(/[&<>"']/g, (char) => ({
    "&": "&amp;",
    "<": "&lt;",
    ">": "&gt;",
    '"': "&quot;",
    "'": "&#39;"
  })[char]);
}

function publicCoverUrl(path) {
  if (!path) return "";
  const safePath = String(path).split("/").map(encodeURIComponent).join("/");
  return SUPABASE_URL + "/storage/v1/object/public/magazine-covers/" + safePath;
}

export async function onRequest(context) {
  const { request, params } = context;
  const id = String(params.id || "");
  const fallbackUrl = new URL("/reader.html?id=" + encodeURIComponent(id), request.url).toString();

  if (!/^[0-9a-f-]{36}$/i.test(id)) {
    return Response.redirect(new URL("/", request.url), 302);
  }

  let title = "Majalah Pemantauan Situasi Politik Makassar";
  let description = "Baca edisi Majalah Pemantauan Situasi Politik Kota Makassar.";
  let image = "";

  try {
    const endpoint = new URL(SUPABASE_URL + "/rest/v1/magazines");
    endpoint.searchParams.set("id", "eq." + id);
    endpoint.searchParams.set("status", "eq.published");
    endpoint.searchParams.set("select", "title,month,year,description,cover_path");

    const response = await fetch(endpoint.toString(), {
      headers: {
        apikey: SUPABASE_ANON_JWT,
        Authorization: "Bearer " + SUPABASE_ANON_JWT,
      }
    });

    if (response.ok) {
      const rows = await response.json();
      const magazine = rows && rows[0];
      if (magazine) {
        title = magazine.title || title;
        const edition = [magazine.month, magazine.year].filter(Boolean).join(" ");
        const savedDescription = String(magazine.description || "").trim();
        // Abaikan keterangan sangat pendek/placeholder seperti "Tes Operator Upload".
        description = savedDescription.length >= 60
          ? savedDescription
          : "Edisi " + (edition || "terbaru") +
            " dari Majalah Pemantauan Situasi Politik Makassar. " +
            "Menyajikan dokumentasi, pemantauan, dan analisis perkembangan situasi politik lokal Kota Makassar.";
        if (magazine.cover_path) image = publicCoverUrl(magazine.cover_path);
      }
    }
  } catch (error) {
    // Keep a useful generic preview and still open the reader if the API is temporarily unavailable.
  }

  // Pertahankan query string agar tautan versi baru dapat melewati cache preview WhatsApp.
  const shareUrl = new URL(request.url).toString();
  const imageMeta = image ? `\n<meta property="og:image" content="${escapeHtml(image)}">\n<meta property="og:image:secure_url" content="${escapeHtml(image)}">\n<meta property="og:image:alt" content="Sampul ${escapeHtml(title)}">\n<meta name="twitter:image" content="${escapeHtml(image)}">` : "";
  const html = `<!doctype html>
<html lang="id">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width,initial-scale=1">
<title>${escapeHtml(title)} - Majalah Pemantauan Situasi Politik Makassar</title>
<meta name="description" content="${escapeHtml(description)}">
<link rel="canonical" href="${escapeHtml(shareUrl)}">
<meta property="og:type" content="article">
<meta property="og:site_name" content="Majalah Pemantauan Situasi Politik Makassar">
<meta property="og:title" content="${escapeHtml(title)}">
<meta property="og:description" content="${escapeHtml(description)}">
<meta property="og:url" content="${escapeHtml(shareUrl)}">
${imageMeta}
<meta name="twitter:card" content="summary_large_image">
<meta name="twitter:title" content="${escapeHtml(title)}">
<meta name="twitter:description" content="${escapeHtml(description)}">
<meta http-equiv="refresh" content="0;url=${escapeHtml(fallbackUrl)}">
</head>
<body>
<p>Membuka majalah… Jika halaman tidak berpindah, <a href="${escapeHtml(fallbackUrl)}">tekan di sini untuk membaca majalah</a>.</p>
<script>window.location.replace(${JSON.stringify(fallbackUrl)});</script>
</body>
</html>`;

  return new Response(html, {
    headers: {
      "content-type": "text/html; charset=utf-8",
      "cache-control": "no-store, no-cache, must-revalidate, max-age=0",
      "x-content-type-options": "nosniff"
    }
  });
}
