
/* =================================
   PEMBACA MAJALAH POLITIK MAKASSAR
================================= */

"use strict";

let PDF_URL = "";
const MAGAZINE_ID = new URLSearchParams(window.location.search).get("id");

const bookElement = document.getElementById("book");
const bookHolder = document.getElementById("book-holder");
const bookArea = document.getElementById("book-area");
const zoomScroll = document.getElementById("zoom-scroll");
const zoomStage = document.getElementById("zoom-stage");
const shell = document.getElementById("reader-shell");
const statusText = document.getElementById("status");

let pdf = null;
let pageFlip = null;
let currentIndex = 0;
let totalPages = 0;

let pageWidth = 300;
let pageHeight = 424;

let zoom = 1;
let panMode = false;
let soundEnabled = true;

let audioContext = null;
let pageCache = new Map();
let rendering = new Map();

let flipReady = false;


async function catatAnalitik(magazineId, eventType) {
  try {
    const config = window.SUPABASE_CONFIG;
    if (!config?.url || !config?.anonKey) return;
    await fetch(config.url + "/functions/v1/record-magazine-analytics", {
      method: "POST",
      headers: { "Content-Type": "application/json", "apikey": config.anonKey },
      body: JSON.stringify({ magazine_id: magazineId, event_type: eventType }),
      keepalive: true
    });
  } catch (error) {
    console.warn("Statistik majalah tidak dapat dikirim:", error);
  }
}

/* SIMPAN POSISI MEMBACA */

let STORAGE_KEY = "";

function saveReadingPosition() {
  try {
    localStorage.setItem(
      STORAGE_KEY,
      String(currentIndex)
    );

    console.log(
      "Posisi membaca berhasil disimpan:",
      currentIndex
    );

  } catch (error) {
    console.error(
      "Gagal menyimpan posisi membaca:",
      error
    );

    statusText.textContent =
      "Gagal menyimpan posisi membaca.";
  }
}

function getSavedReadingPosition() {
  try {
    const saved = localStorage.getItem(STORAGE_KEY);

    if (saved === null) return 0;

    const index = Number(saved);

    if (!Number.isInteger(index)) return 0;

    return Math.max(
      0,
      Math.min(index, totalPages - 1)
    );

  } catch (error) {
    console.error(
      "Gagal mengambil posisi membaca:",
      error
    );

    return 0;
  }
}

/* UKURAN HALAMAN */

function calculateDimensions() {
  const width = bookArea.clientWidth;
  const height = bookArea.clientHeight;

  pageWidth = Math.min(
    width / 2.12,
    height * 0.707 * 0.94
  );

  pageWidth = Math.max(150, pageWidth);
  pageHeight = pageWidth / 0.707;
}

/* RENDER PDF */

async function renderPDFPage(number) {
  if (pageCache.has(number)) {
    return pageCache.get(number);
  }

  if (rendering.has(number)) {
    return rendering.get(number);
  }

  const task = (async () => {
    const page = await pdf.getPage(number);
    const viewport = page.getViewport({ scale: 2.5 });

    const canvas = document.createElement("canvas");
    canvas.width = Math.ceil(viewport.width);
    canvas.height = Math.ceil(viewport.height);

    await page.render({
      canvasContext: canvas.getContext("2d"),
      viewport
    }).promise;

    pageCache.set(number, canvas);
    return canvas;
  })();

  rendering.set(number, task);

  try {
    return await task;
  } finally {
    rendering.delete(number);
  }
}

/* MEMBUAT HALAMAN */

function createPages() {
  bookElement.innerHTML = "";

  for (let i = 1; i <= totalPages; i++) {
    const page = document.createElement("div");
    page.className = "page";

    const content = document.createElement("div");
    content.className = "page-content";
    content.id = "page-content-" + i;

    const loading = document.createElement("div");
    loading.className = "loading-page";
    loading.textContent = "Memuat halaman...";

    content.appendChild(loading);
    page.appendChild(content);
    bookElement.appendChild(page);
  }
}

/* MENGISI HALAMAN */

async function fillPage(number) {
  if (number < 1 || number > totalPages) return;

  const container = document.getElementById(
    "page-content-" + number
  );

  if (!container || container.dataset.loaded === "yes") return;

  try {
    const canvas = await renderPDFPage(number);
    const displayCanvas = document.createElement("canvas");

    displayCanvas.width = canvas.width;
    displayCanvas.height = canvas.height;

    displayCanvas.getContext("2d").drawImage(canvas, 0, 0);

    container.innerHTML = "";
    container.appendChild(displayCanvas);
    container.dataset.loaded = "yes";

  } catch (error) {
    console.error(error);
    container.textContent = "Gagal memuat halaman.";
  }
}

async function loadNearbyPages(index) {
  const first = Math.max(1, index);
  const last = Math.min(totalPages, index + 3);

  const jobs = [];

  for (let n = first; n <= last; n++) {
    jobs.push(fillPage(n));
  }

  await Promise.all(jobs);
}

/* MEMBANGUN FLIPBOOK */

async function buildReader(startIndex = 0) {
  flipReady = false;
  calculateDimensions();

  if (pageFlip) {
    try {
      pageFlip.destroy();
    } catch (error) {
      console.log(error);
    }

    pageFlip = null;
  }

  createPages();

  bookElement.style.width = (pageWidth * 2) + "px";
  bookElement.style.height = pageHeight + "px";

  bookHolder.style.width = (pageWidth * 2) + "px";
  bookHolder.style.height = pageHeight + "px";

  if (!window.St || !window.St.PageFlip) {
    throw new Error("Pustaka PageFlip tidak berhasil dimuat.");
  }

  pageFlip = new St.PageFlip(bookElement, {
    width: pageWidth,
    height: pageHeight,
    size: "fixed",
    minWidth: 150,
    maxWidth: 700,
    minHeight: 210,
    maxHeight: 990,
    showCover: true,
    usePortrait: false,
    startPage: startIndex,
    flippingTime: 850,
    drawShadow: true,
    maxShadowOpacity: 0.55,
    mobileScrollSupport: false,
    useMouseEvents: true,
    swipeDistance: 30,
    clickEventForward: true
  });

  pageFlip.loadFromHTML(
    bookElement.querySelectorAll(".page")
  );

  pageFlip.on("flip", async event => {
    currentIndex = event.data;

    saveReadingPosition();
    updatePageNumber();

    await loadNearbyPages(currentIndex + 1);

    playPaperSound();
  });

  await loadNearbyPages(startIndex + 1);

  await new Promise(resolve => setTimeout(resolve, 250));

  flipReady = true;

  updatePageNumber();
  updateZoom();
}

/* NAVIGASI HALAMAN */

function nextPage() {
  if (!pageFlip || !flipReady) return;
  if (currentIndex >= totalPages - 1) return;

  pageFlip.flipNext();
}

function previousPage() {
  if (!pageFlip || !flipReady) return;
  if (currentIndex <= 0) return;

  pageFlip.flipPrev();
}

/* LOMPAT LANGSUNG KE HALAMAN */

function jumpToPage(inputId) {
  if (!pageFlip || !flipReady) {
    statusText.textContent =
      "Majalah masih dimuat. Silakan tunggu.";
    return;
  }

  const input = document.getElementById(inputId);

  if (!input) return;

  const pageNumber = Number(input.value);

  if (
    input.value.trim() === "" ||
    !Number.isInteger(pageNumber) ||
    pageNumber < 1 ||
    pageNumber > totalPages
  ) {
    statusText.textContent =
      "Masukkan nomor halaman antara 1 sampai " +
      totalPages + ".";

    input.focus();
    return;
  }

  const targetIndex = pageNumber - 1;

  if (targetIndex === currentIndex) {
    statusText.textContent =
      "Anda sedang berada di halaman tersebut.";
    return;
  }

  if (typeof pageFlip.turnToPage !== "function") {
    statusText.textContent =
      "Fungsi navigasi halaman tidak tersedia.";
    console.error("PageFlip turnToPage() tidak ditemukan.");
    return;
  }

  statusText.textContent =
    "Membuka halaman " + pageNumber + "...";

  pageFlip.turnToPage(targetIndex);
}

/* HUBUNGKAN TOMBOL LOMPAT HALAMAN */

const jumpButton = document.getElementById("jump-button");
const jumpInput = document.getElementById("jump-page");

const fsJumpButton = document.getElementById("fs-jump-button");
const fsJumpInput = document.getElementById("fs-jump-page");

if (jumpButton) {
  jumpButton.onclick = () => jumpToPage("jump-page");
}

if (fsJumpButton) {
  fsJumpButton.onclick = () => jumpToPage("fs-jump-page");
}

if (jumpInput) {
  jumpInput.addEventListener("keydown", event => {
    if (event.key === "Enter") {
      event.preventDefault();
      jumpToPage("jump-page");
    }
  });
}

if (fsJumpInput) {
  fsJumpInput.addEventListener("keydown", event => {
    if (event.key === "Enter") {
      event.preventDefault();
      jumpToPage("fs-jump-page");
    }
  });
}

/* NOMOR HALAMAN DAN INDIKATOR PROGRES */

function updatePageNumber() {
  const label = document.getElementById("page-number");

  if (currentIndex === 0) {
    label.textContent = "Sampul";
  } else {
    const first = currentIndex + 1;
    const second = Math.min(currentIndex + 2, totalPages);

    label.textContent =
      "Halaman " + first + "–" + second +
      " dari " + totalPages;
  }

  document.getElementById("prev").disabled = currentIndex <= 0;
  document.getElementById("fs-prev").disabled = currentIndex <= 0;
  document.getElementById("next").disabled = currentIndex >= totalPages - 1;
  document.getElementById("fs-next").disabled = currentIndex >= totalPages - 1;

  // SINKRONISASI KOLOM LOMPAT HALAMAN
  const selectedPage = currentIndex + 1;

  if (jumpInput) {
    jumpInput.value = selectedPage;
    jumpInput.max = totalPages;
  }

  if (fsJumpInput) {
    fsJumpInput.value = selectedPage;
    fsJumpInput.max = totalPages;
  }

  // MENGHITUNG HALAMAN YANG SUDAH DICAPAI
  const viewedPages = currentIndex === 0
    ? 1
    : Math.min(totalPages, currentIndex + 2);

  // MENGHITUNG PERSENTASE
  const percentage = totalPages > 0
    ? Math.round((viewedPages / totalPages) * 100)
    : 0;

  const progressPosition =
    document.getElementById("progress-position");

  if (progressPosition) {
    progressPosition.textContent =
      currentIndex === 0
        ? "Sampul majalah"
        : "Halaman " + viewedPages + " dari " + totalPages;
  }

  const progressPercent =
    document.getElementById("progress-percent");

  if (progressPercent) {
    progressPercent.textContent = percentage + "%";
  }

  const progressBar =
    document.getElementById("progress-bar");

  if (progressBar) {
    progressBar.style.width = percentage + "%";
  }
}

/* SUARA KERTAS */

function playPaperSound() {
  if (!soundEnabled) return;

  try {
    const AudioClass =
      window.AudioContext || window.webkitAudioContext;

    if (!AudioClass) return;

    if (!audioContext) audioContext = new AudioClass();

    if (audioContext.state === "suspended") {
      audioContext.resume();
    }

    const duration = 0.22;

    const buffer = audioContext.createBuffer(
      1,
      audioContext.sampleRate * duration,
      audioContext.sampleRate
    );

    const data = buffer.getChannelData(0);

    for (let i = 0; i < data.length; i++) {
      data[i] = (Math.random() * 2 - 1) *
        (1 - i / data.length);
    }

    const source = audioContext.createBufferSource();
    const filter = audioContext.createBiquadFilter();
    const gain = audioContext.createGain();

    filter.type = "bandpass";
    filter.frequency.value = 1200;

    gain.gain.setValueAtTime(0.0001, audioContext.currentTime);
    gain.gain.linearRampToValueAtTime(
      0.10,
      audioContext.currentTime + 0.03
    );
    gain.gain.exponentialRampToValueAtTime(
      0.0001,
      audioContext.currentTime + duration
    );

    source.buffer = buffer;
    source.connect(filter);
    filter.connect(gain);
    gain.connect(audioContext.destination);
    source.start();

  } catch (error) {
    console.log(error);
  }
}

/* ZOOM */

function updateZoom() {
  const bookW = pageWidth * 2;
  const bookH = pageHeight;

  const scaledWidth = bookW * zoom;
  const scaledHeight = bookH * zoom;

  const stageWidth = Math.max(
    bookArea.clientWidth,
    scaledWidth
  );

  const stageHeight = Math.max(
    bookArea.clientHeight,
    scaledHeight
  );

  zoomStage.style.width = stageWidth + "px";
  zoomStage.style.height = stageHeight + "px";

  const left = Math.max(0, (stageWidth - scaledWidth) / 2);
  const top = Math.max(0, (stageHeight - scaledHeight) / 2);

  bookHolder.style.left = left + "px";
  bookHolder.style.top = top + "px";
  bookHolder.style.transform = "scale(" + zoom + ")";

  document.getElementById("zoom-level").textContent =
    Math.round(zoom * 100) + "%";

  bookArea.classList.toggle("pan-mode", panMode);

  requestAnimationFrame(() => {
    const maxLeft = Math.max(
      0,
      zoomScroll.scrollWidth - zoomScroll.clientWidth
    );

    const maxTop = Math.max(
      0,
      zoomScroll.scrollHeight - zoomScroll.clientHeight
    );

    zoomScroll.scrollLeft = Math.min(
      zoomScroll.scrollLeft,
      maxLeft
    );

    zoomScroll.scrollTop = Math.min(
      zoomScroll.scrollTop,
      maxTop
    );
  });
}

function zoomIn() {
  zoom = Math.min(3, zoom + 0.2);
  updateZoom();
}

function zoomOut() {
  zoom = Math.max(0.25, zoom - 0.2);
  updateZoom();

  if (zoom <= 0.25) {
    zoomScroll.scrollLeft = 0;
    zoomScroll.scrollTop = 0;
  }
}

function resetZoom() {
  zoom = 1;
  updateZoom();
  zoomScroll.scrollLeft = 0;
  zoomScroll.scrollTop = 0;
}

/* MODE GESER */

function setPanMode(enabled) {
  panMode = enabled;

  document.getElementById("pan-toggle").textContent =
    panMode ? "Mode Geser: Aktif" : "Mode Geser: Mati";

  document.getElementById("fs-pan").textContent =
    panMode ? "Geser: Aktif" : "Mode Geser";

  document.getElementById("pan-toggle").classList.toggle("active", panMode);
  document.getElementById("fs-pan").classList.toggle("active", panMode);

  bookArea.classList.toggle("pan-mode", panMode);
}

document.getElementById("pan-toggle").onclick = () => {
  setPanMode(!panMode);
};

document.getElementById("fs-pan").onclick = () => {
  setPanMode(!panMode);
};

/* PINCH DAN PANNING */

const MIN_ZOOM = 0.25;
const MAX_ZOOM = 3;

let pointers = new Map();

let dragging = false;
let dragStartX = 0;
let dragStartY = 0;
let scrollStartX = 0;
let scrollStartY = 0;
let pinchDistance = 0;
let pinchZoom = 1;

function pointerDistance(a, b) {
  return Math.hypot(a.x - b.x, a.y - b.y);
}

bookArea.addEventListener("pointerdown", event => {
  if (panMode) {
    event.preventDefault();
    event.stopPropagation();
  }

  pointers.set(event.pointerId, {
    x: event.clientX,
    y: event.clientY
  });

  if (pointers.size === 2) {
    dragging = false;
    bookArea.classList.remove("dragging");

    const points = [...pointers.values()];
    pinchDistance = pointerDistance(points[0], points[1]);
    pinchZoom = zoom;
    return;
  }

  // Mode Geser dapat dimulai pada ukuran berapa pun.
  // Jika area memang belum overflow, posisi scroll akan tetap di batasnya.
  if (panMode && pointers.size === 1) {
    dragging = true;

    dragStartX = event.clientX;
    dragStartY = event.clientY;

    scrollStartX = zoomScroll.scrollLeft;
    scrollStartY = zoomScroll.scrollTop;

    bookArea.classList.add("dragging");

    try {
      bookArea.setPointerCapture(event.pointerId);
    } catch (error) {}
  }
}, true);

bookArea.addEventListener("pointermove", event => {
  if (!pointers.has(event.pointerId)) return;

  if (panMode) {
    event.preventDefault();
    event.stopPropagation();
  }

  pointers.set(event.pointerId, {
    x: event.clientX,
    y: event.clientY
  });

  if (pointers.size === 2) {
    event.preventDefault();

    const points = [...pointers.values()];
    const distance = pointerDistance(points[0], points[1]);

    if (pinchDistance > 0) {
      zoom = Math.max(
        MIN_ZOOM,
        Math.min(MAX_ZOOM, pinchZoom * distance / pinchDistance)
      );

      updateZoom();
    }

    return;
  }

  if (dragging && panMode) {
    event.preventDefault();

    const dx = event.clientX - dragStartX;
    const dy = event.clientY - dragStartY;

    // Batasi pergeseran sesuai area yang benar-benar dapat digulir.
    const maxLeft = Math.max(0, zoomScroll.scrollWidth - zoomScroll.clientWidth);
    const maxTop = Math.max(0, zoomScroll.scrollHeight - zoomScroll.clientHeight);

    zoomScroll.scrollLeft = Math.max(0, Math.min(maxLeft, scrollStartX - dx));
    zoomScroll.scrollTop = Math.max(0, Math.min(maxTop, scrollStartY - dy));
  }
}, { passive: false, capture: true });

function removePointer(event) {
  pointers.delete(event.pointerId);

  if (pointers.size < 2) pinchDistance = 0;

  if (pointers.size === 0) {
    dragging = false;
    bookArea.classList.remove("dragging");
  }
}

bookArea.addEventListener("pointerup", removePointer);
bookArea.addEventListener("pointercancel", removePointer);
bookArea.addEventListener("lostpointercapture", removePointer);

/* LAYAR PENUH */

async function enterFullscreen() {
  try {
    if (shell.requestFullscreen) {
      await shell.requestFullscreen();
    } else if (shell.webkitRequestFullscreen) {
      shell.webkitRequestFullscreen();
    } else {
      throw new Error("Layar penuh tidak didukung browser.");
    }
  } catch (error) {
    statusText.textContent =
      "Tidak dapat membuka layar penuh: " + error.message;
  }
}

function exitFullscreen() {
  if (document.fullscreenElement) {
    document.exitFullscreen();
  } else if (document.webkitFullscreenElement) {
    document.webkitExitFullscreen();
  }
}

/* PENYESUAIAN TAMPILAN LAYAR */

function onFullscreenChange() {
  // Jangan hancurkan dan bangun ulang PageFlip saat transisi fullscreen.
  // Perubahan ukuran cukup ditangani dengan menghitung ulang area zoom.
  zoom = 1;

  zoomScroll.scrollLeft = 0;
  zoomScroll.scrollTop = 0;

  requestAnimationFrame(() => {
    requestAnimationFrame(() => {
      updateZoom();
    });
  });
}

document.addEventListener(
  "fullscreenchange",
  onFullscreenChange
);

document.addEventListener(
  "webkitfullscreenchange",
  onFullscreenChange
);

window.addEventListener("resize", () => {
  requestAnimationFrame(() => {
    if (pdf && pageFlip) {
      updateZoom();
    }
  });
});

/* TOMBOL */

document.getElementById("prev").onclick = previousPage;
document.getElementById("next").onclick = nextPage;
document.getElementById("fs-prev").onclick = previousPage;
document.getElementById("fs-next").onclick = nextPage;

document.getElementById("zoom-in").onclick = zoomIn;
document.getElementById("zoom-out").onclick = zoomOut;
document.getElementById("zoom-reset").onclick = resetZoom;

document.getElementById("fullscreen").onclick = enterFullscreen;
document.getElementById("exit-fullscreen").onclick = exitFullscreen;

document.getElementById("sound").onclick = () => {
  soundEnabled = !soundEnabled;

  document.getElementById("sound").textContent =
    soundEnabled ? "Suara: Aktif" : "Suara: Mati";
};

/* KEYBOARD */

document.addEventListener("keydown", event => {
  if (
    event.target &&
    (
      event.target.tagName === "INPUT" ||
      event.target.tagName === "TEXTAREA"
    )
  ) {
    return;
  }

  if (event.key === "ArrowRight") nextPage();
  if (event.key === "ArrowLeft") previousPage();
  if (event.key === "+" || event.key === "=") zoomIn();
  if (event.key === "-") zoomOut();
  if (event.key === "0") resetZoom();
});

/* SIMPAN POSISI SAAT MENINGGALKAN HALAMAN */

window.addEventListener("pagehide", () => {
  if (pageFlip && flipReady) {
    saveReadingPosition();
  }
});

document.addEventListener("visibilitychange", () => {
  if (document.visibilityState === "hidden" && pageFlip && flipReady) {
    saveReadingPosition();
  }
});


/* KATALOG EDISI LAINNYA */
async function loadOtherEditions(supabase, currentMagazineId) {
  const section = document.getElementById("other-editions");
  const track = document.getElementById("other-editions-track");
  if (!section || !track || !supabase) return;
  try {
    const { data, error } = await supabase
      .from("magazines")
      .select("id, title, month, year, cover_path, published_at")
      .eq("status", "published")
      .order("published_at", { ascending: false })
      .limit(12);
    if (error) throw error;
    const editions = (data || [])
      .filter(item => item.id !== currentMagazineId && item.cover_path)
      .slice(0, 8);
    track.replaceChildren();
    if (!editions.length) { section.hidden = true; return; }
    editions.forEach(item => {
      const link = document.createElement("a");
      link.className = "other-edition-card";
      link.href = "reader.html?id=" + encodeURIComponent(item.id);
      link.setAttribute("aria-label", "Baca " + (item.title || "edisi majalah"));
      const image = document.createElement("img");
      image.className = "other-edition-cover";
      image.src = supabase.storage.from("magazine-covers").getPublicUrl(item.cover_path).data.publicUrl;
      image.alt = "Sampul " + (item.title || "majalah");
      image.loading = "lazy";
      const title = document.createElement("div");
      title.className = "other-edition-title";
      title.textContent = item.title || "Majalah Pemantauan Situasi Politik";
      const date = document.createElement("div");
      date.className = "other-edition-date";
      date.textContent = [item.month, item.year].filter(Boolean).join(" ");
      link.append(image, title, date);
      track.appendChild(link);
    });
  } catch (error) {
    console.warn("Katalog edisi lainnya tidak dapat dimuat:", error);
    track.innerHTML = '<div class="other-editions-empty">Katalog edisi lainnya belum dapat dimuat.</div>';
  }
}

/* MULAI PEMBACA */

async function startReader() {
  try {
    statusText.textContent = "Memeriksa pustaka pembaca...";

    if (!window.pdfjsLib) {
      throw new Error("PDF.js tidak berhasil dimuat.");
    }

    if (!window.St || !window.St.PageFlip) {
      throw new Error("PageFlip tidak berhasil dimuat.");
    }

    pdfjsLib.GlobalWorkerOptions.workerSrc =
      "https://cdnjs.cloudflare.com/ajax/libs/pdf.js/3.11.174/pdf.worker.min.js";

    statusText.textContent = "Mengambil data majalah...";

    const supabase = window.magazineSupabase;

    if (!supabase) {
      throw new Error("Koneksi Supabase tidak tersedia.");
    }

    if (!MAGAZINE_ID) {
      throw new Error("ID majalah tidak ditemukan. Silakan buka majalah dari katalog.");
    }

    const { data: majalah, error: magazineError } = await supabase
      .from("magazines")
      .select("id, title, month, year, pdf_path, status")
      .eq("id", MAGAZINE_ID)
      .eq("status", "published")
      .single();

    if (magazineError) {
      throw new Error("Data majalah tidak dapat ditemukan: " + magazineError.message);
    }

    if (!majalah || !majalah.pdf_path) {
      throw new Error("File PDF majalah belum tersedia.");
    }

    catatAnalitik(majalah.id, "reader_open");

    PDF_URL = supabase.storage
      .from("magazine-pdf")
      .getPublicUrl(majalah.pdf_path).data.publicUrl;

    if (!PDF_URL) {
      throw new Error("Alamat PDF majalah tidak berhasil dibuat.");
    }

    const titleElement = document.getElementById("magazine-title");
    if (titleElement) {
      titleElement.textContent =
        "Edisi " + majalah.month + " " + majalah.year;
    }

    document.title = majalah.title + " | Pemantauan Situasi Politik Makassar";

    loadOtherEditions(supabase, majalah.id);

    // Tautan berbagi memakai endpoint Pages agar metadata Open Graph
    // menampilkan sampul dan informasi edisi yang tepat di WhatsApp.
    const shareUrl = new URL(
      "/share/" + encodeURIComponent(String(majalah.id)),
      window.location.origin
    ).href;
    const shareButton = document.getElementById("share-magazine");

    if (shareButton) {
      shareButton.onclick = async () => {
        catatAnalitik(majalah.id, "share_click");
        const shareData = {
          title: majalah.title,
          text: "Baca " + majalah.title +
            " - Majalah Pemantauan Situasi Politik Makassar.",
          url: shareUrl
        };

        if (navigator.share) {
          try {
            await navigator.share(shareData);
          } catch (shareError) {
            if (shareError.name !== "AbortError") {
              try {
                await navigator.clipboard.writeText(shareUrl);
                alert("Tautan berbagi berhasil disalin.");
              } catch (clipboardError) {
                window.prompt("Salin tautan majalah berikut:", shareUrl);
              }
            }
          }
        } else {
          try {
            await navigator.clipboard.writeText(shareUrl);
            alert("Tautan berbagi berhasil disalin.");
          } catch (clipboardError) {
            window.prompt("Salin tautan majalah berikut:", shareUrl);
          }
        }
      };
    }

    STORAGE_KEY =
      "majalah-politik-makassar:last-page:" + majalah.id;

    statusText.textContent = "Membuka file majalah...";

    pdf = await pdfjsLib.getDocument({
      url: PDF_URL
    }).promise;

    totalPages = pdf.numPages;

    if (totalPages < 1) {
      throw new Error("PDF tidak memiliki halaman.");
    }

    statusText.textContent =
      "Memeriksa posisi membaca terakhir...";

    const savedIndex = getSavedReadingPosition();

    currentIndex = savedIndex;

    await buildReader(savedIndex);

    if (savedIndex > 0) {
      statusText.textContent =
        "Melanjutkan bacaan dari halaman " +
        (savedIndex + 1) + ".";
    } else {
      statusText.textContent = "Majalah siap dibaca.";
    }

  } catch (error) {
    console.error(error);

    statusText.textContent =
      "Pembaca gagal dimuat: " + error.message;
  }
}

/* JALANKAN */

startReader();
