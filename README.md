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

Mode lawan bot langsung bisa dipakai. Mode online perlu Supabase.

## Cheat (mode Custom)

Buka papan Custom, klik kanan → **Inspect** → tab **Console**, lalu ketik:

```js
unlimitedEnergy()
```

Energi selalu terisi penuh. Ketik lagi untuk mematikan. Lawan bot, hanya energimu yang terisi; dua pemain di satu layar, energi kedua tim terisi. Memuat ulang halaman mematikan cheat. Tidak tersedia di permainan online.

```js
unlimitedMove()
```

Rajamu bisa pindah ke petak mana pun, termasuk memakan bidak musuh, tapi tidak bisa memakan Raja lawan atau masuk ke petak yang terancam. Cara mematikan dan batasannya sama seperti di atas.

```js
unlimitedSubaru()
```

Return by Death milik Natsuki Subaru di timmu bekerja setiap kali ia akan dibunuh, tanpa jeda 6 giliran. Cara mematikan dan batasannya sama seperti di atas.

## Setup Supabase (sekali saja)

1. Buat akun dan proyek di https://supabase.com.
2. Login dan hubungkan proyek. `PROJECT_REF` adalah kode di URL dashboard.

```bash
npx supabase login
```

```bash
npx supabase link --project-ref PROJECT_REF
```

3. Buat tabel dan pasang fungsi pemeriksa langkah.

```bash
npx supabase db push --remote
```

```bash
npx supabase functions deploy game --use-api
```

4. Salin `.env.example` menjadi `.env.local`, isi **Project URL** dan **Publishable key** dari dashboard. Jangan pernah mengisi kunci *secret*.
5. Jalankan ulang `npm run dev`. Untuk mencoba dua pemain di satu komputer, buka link undangan di jendela privat (incognito).

Di pengaturan Realtime, akses channel publik harus tetap diizinkan.

## Deploy ke Vercel

Impor proyek dengan preset **Vite** (build `npm run build`, output `dist`), lalu tambahkan `VITE_SUPABASE_URL` dan `VITE_SUPABASE_PUBLISHABLE_KEY` di Environment Variables.

## Uji lokal tanpa Supabase

Jalankan `npm run mock`, isi `.env.local` dengan `VITE_SUPABASE_URL=http://127.0.0.1:54321` dan `VITE_SUPABASE_PUBLISHABLE_KEY=apa-saja`, lalu `npm run dev`.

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
