# Catur Anime

Mode Normal: catur biasa melawan bot (Stockfish.js, 5 level) atau melawan teman lewat link. Ada 5 tema warna.

Bahasa bawaan English; Bahasa Indonesia bisa dipilih di Settings (`src/i18n.ts`).

Alurnya: halaman utama (`/`) → pilih mode → atur karakter (Custom) → pilih level → main.

Mode Custom (`/custom.html`): karakter, skill, dan energi. Lawan bot (5 level, `src/custom/bot.ts`) atau dua pemain di satu layar. Potret karakter di `src/custom/art.ts`; aturannya di `src/custom/engine.ts`, data karakter di `src/custom/characters.ts`.

## Menjalankan

```bash
npm install
```

```bash
npm run dev
```

Mode lawan bot langsung bisa dipakai. Mode online perlu server di folder `server/`.

## Cheat (mode Custom)

1. Buka papan Custom.
2. Klik kanan → **Inspect** → tab **Console**.
3. Ketik salah satu perintah di bawah, lalu Enter. Ketik lagi untuk mematikan.

| Perintah | Efek |
| --- | --- |
| `unlimitedEnergy()` | Energi selalu terisi penuh. |
| `unlimitedGiliran()` | Skill Raja siap di setiap giliran, tanpa menunggu. Syarat lain skill itu tetap berlaku. |
| `unlimitedSubaru()` | Return by Death milik Natsuki Subaru bekerja setiap kali ia akan dibunuh, tanpa jeda 6 giliran. |

- Beberapa cheat bisa aktif bersamaan.
- Lawan bot, hanya timmu yang terkena. Dua pemain di satu layar, kedua tim terkena.
- Memuat ulang halaman mematikan semua cheat.
- Tidak tersedia di permainan online.

## Server online

Folder `server/` berisi satu server Node.js untuk ruangan, lobi, dan kabar langkah. Datanya di PostgreSQL; tabelnya dibuat sendiri saat server menyala.

Uji lokal tanpa database (ruangan hilang saat server berhenti):

```bash
npm run server
```

```bash
npm run dev
```

Untuk mencoba dua pemain di satu komputer, buka link undangan di jendela privat (incognito).

### Pasang di hosting

1. Bangun servernya, lalu unggah `dist-server/index.js` dan `server/package.json` ke satu folder di luar `public`.

```bash
npm run build:server
```

2. Di folder itu jalankan `npm install --omit=dev`, lalu isi `DATABASE_URL` di variabel aplikasi atau file `.env`. Server mendengarkan `127.0.0.1` di `PORT`.
3. Arahkan satu alamat HTTPS (dengan WebSocket) ke aplikasi itu.
4. Isi alamat itu di `.env.production`, jalankan `npm run build`, lalu unggah isi `dist/`.

Tes terhadap PostgreSQL sungguhan: isi `TEST_DATABASE_URL` dengan database kosong, lalu `npm test`.

Folder `supabase/` dan `api/` masih dipakai versi lama yang sedang tayang; aturan ruangannya (`logic.ts`) dipakai bersama.

## Lain-lain

- Tes: `npm test`
- Level bot: `src/levels.ts`
- Warna tema: `src/style.css`, daftar nama di `src/theme.ts`
- Siapa pun bisa membuat ruangan; belum ada pembatasan jumlah permintaan dan ruangan lama tidak dihapus otomatis.

## Lisensi

Proyek ini menyertakan Stockfish.js yang berlisensi GPLv3. Kalau aplikasinya disebarkan, kode sumbernya perlu ikut disediakan dengan lisensi yang sama.

## Adu kekuatan level bot Custom

```bash
ARENA=1 npx vitest run scripts/arena.test.ts
```

Hasil ditulis ke `arena.txt`.
