// Layar loading. Elemennya disisipkan ke tiap file HTML oleh vite.config.ts, supaya tampil sebelum script dan CSS dimuat.
const loader = () => document.getElementById('loader');

export function showLoader() {
  const el = loader();
  if (!el) return;
  el.style.animation = 'none'; // batas 10 detik untuk halaman lama sudah lewat
  el.hidden = false;
  el.classList.remove('done');
}

/** Dipanggil setelah halaman selesai digambar; menunggu huruf judul sebentar supaya teks tidak berubah bentuk. */
export function hideLoader(): Promise<void> {
  const limit = new Promise((done) => setTimeout(done, 1200));
  // Tanpa requestAnimationFrame: tab yang tidak digambar tidak pernah memanggilnya, dan layar ini menahan semua klik.
  return Promise.race([document.fonts.ready, limit]).then(() => {
    const el = loader();
    el?.classList.add('done');
    return new Promise((shown) => setTimeout(() => {
      // Bahasa bisa diganti saat layar ini masih memudar; jangan sembunyikan yang baru.
      if (el?.classList.contains('done')) el.hidden = true;
      shown();
    }, 300));
  });
}

// Kembali lewat tombol Back bisa memunculkan halaman yang disimpan browser, lengkap dengan layar loadingnya.
addEventListener('pageshow', (event) => event.persisted && hideLoader());
