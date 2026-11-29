/* =====================================
   SUPABASE CLIENT
   E-MAJALAH POLITIK MAKASSAR
===================================== */

(function () {
  "use strict";

  const config = window.SUPABASE_CONFIG;

  if (!config || !config.url || !config.anonKey) {
    console.error("Konfigurasi Supabase belum tersedia.");
    return;
  }

  if (!window.supabase || !window.supabase.createClient) {
    console.error("Library Supabase belum berhasil dimuat.");
    return;
  }

  window.magazineSupabase = window.supabase.createClient(
    config.url,
    config.anonKey
  );

  console.log("Koneksi Supabase berhasil diinisialisasi.");
})();
