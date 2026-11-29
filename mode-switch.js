(function () {
  "use strict";

  const supabase = window.magazineSupabase;
  if (!supabase) return;

  function buatTombol(role) {
    const halamanPublik = ["", "index.html", "reader.html"].includes(
      location.pathname.split("/").pop()
    );

    const tombol = document.createElement("a");
    tombol.href = halamanPublik ? "dashboard.html" : "index.html";
    tombol.textContent = halamanPublik
      ? "↩ Kembali ke Admin"
      : "👁 Lihat Mode Pengunjung";
    tombol.setAttribute("aria-label", tombol.textContent);
    tombol.style.cssText = [
      "position:fixed",
      "right:16px",
      "bottom:18px",
      "z-index:99999",
      "display:inline-flex",
      "align-items:center",
      "justify-content:center",
      "padding:11px 15px",
      "border-radius:999px",
      "background:#701D32",
      "color:#fff",
      "font:600 13px Arial,sans-serif",
      "text-decoration:none",
      "box-shadow:0 3px 14px rgba(0,0,0,.24)",
      "border:2px solid #fff",
      "max-width:calc(100vw - 32px)"
    ].join(";");

    tombol.addEventListener("click", function (event) {
      if (!halamanPublik) {
        event.preventDefault();
        location.href = "index.html";
      }
    });

    document.body.appendChild(tombol);
  }

  async function init() {
    try {
      const { data, error } = await supabase.auth.getSession();
      if (error || !data.session) return;

      const { data: profile, error: profileError } = await supabase
        .from("profiles")
        .select("role")
        .eq("id", data.session.user.id)
        .single();

      if (profileError || !profile ||
          !["admin", "super_admin"].includes(profile.role)) return;

      buatTombol(profile.role);
    } catch (error) {
      console.warn("Mode Pengunjung tidak dapat dimuat:", error);
    }
  }

  if (document.readyState === "loading") {
    document.addEventListener("DOMContentLoaded", init, { once: true });
  } else {
    init();
  }
})();