# Catur Anime

Mode Normal: catur biasa melawan bot (Stockfish.js, 5 level) atau melawan teman lewat link.

Bahasa bawaan English; Bahasa Indonesia bisa dipilih di Settings (`src/i18n.ts`).

Alurnya: beranda (`/`) → Main → pilih mode → cari lawan, lawan komputer, atau ajak teman. Menu utama berupa sidebar di layar lebar dan bilah bawah di HP (`src/topbar.ts`).

Warna mengikuti logo: ungu, gading, dan emas untuk ajakan utama. Semuanya diatur di bagian atas `src/style.css`.

Mode Anime (`/custom.html`, di kode bernama `custom`): karakter, skill, dan energi. Lawan bot (5 level, `src/custom/bot.ts`) atau dua pemain di satu layar. Potret karakter di `src/custom/art.ts`; aturannya di `src/custom/engine.ts`, data karakter di `src/custom/characters.ts`.

## Menjalankan

```bash
npm install
```

```bash
npm run dev
```

Mode lawan bot langsung bisa dipakai. Mode online perlu server di folder `server/`.

## Cheat (mode Anime)

1. Buka papan Anime.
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

Uji lokal tanpa database (ruangan dan akun hilang saat server berhenti, kode masuk dicetak di terminal server):

```bash
npm run server
```

```bash
npm run dev
```

Saat `npm run dev`, game menghubungi server lewat `/server` di alamatnya sendiri.

Untuk mencoba dua pemain di satu komputer, buka link undangan di jendela privat (incognito).

### Jam dan akhir permainan

- Tuan rumah memilih jam di lobi (`src/clocks.ts`). Waktu dihitung di server sejak teman masuk; yang habis waktunya kalah. Di mode Normal hasilnya seri kalau lawannya tinggal Raja.
- Pemain yang terputus 60 detik (`awayMs` di `server/app.ts`) bisa dinyatakan kalah oleh lawannya.
- Pemenang dan sebabnya disimpan di kolom `winner` dan `ended_by` tabel `games`. Waktu habis dicatat saat salah satu pemain bertanya ke server; kalau keduanya pergi, server menutupnya sendiri paling lama 30 detik kemudian (`sweepMs`).

### Teman

- Pemain ditambahkan lewat nama tampil, yang unik tanpa membedakan huruf besar. Paling banyak 200 teman dan permintaan per pemain (`MAX_LINKS` di `server/friends.ts`).
- Status online dan ajakan main lewat WebSocket `/live`. Ajakan hanya sampai kalau teman sedang membuka halaman selain permainan.

Pemain bisa diblokir (tidak bertemu lagi, emote dan permintaannya tidak sampai) dan dilaporkan. Laporan dibaca di halaman admin.

### Halaman admin

`/admin.html`: laporan, cari pemain, ban (1, 7, 30 hari, atau selamanya), dan reset nama. Adminnya ditentukan di server lewat `ADMIN_EMAILS` (beberapa email dipisah koma), lalu masuk seperti biasa dengan email itu. Kosong berarti tidak ada admin. Untuk uji lokal, taruh di `.env.local`.

Pemain yang dibanned dikeluarkan, tidak bisa masuk lagi, dan hilang dari peringkat. Ia masih bisa bermain sebagai tamu, dan permainan yang sedang berjalan boleh diselesaikan.

### Cari lawan

- Pemain dipasangkan kalau mode, jam (`QUEUE_CLOCKS` di `src/clocks.ts`), dan jenis permainannya (Santai atau Peringkat) sama. Mode Anime selalu memakai varian bebas per bidak, tanpa ban list.
- Untuk Peringkat, selisih nilai yang diterima mulai dari 100 dan melebar selama menunggu; setelah satu menit siapa saja boleh (`maxGap` di `server/queue.ts`).
- Antrean disimpan di memori server, jadi hanya berlaku untuk satu proses server. Setelah server dimulai ulang, browser mencari lagi sendiri.

### Peringkat

- Nilai Elo dimulai dari 1200, terpisah untuk Normal dan Anime. Perhitungannya di `server/ladder.ts`: paling banyak 40 angka per permainan, lalu 20 setelah 20 permainan.
- Dihitung hanya kalau tuan rumah memilih Peringkat, kedua pemain masuk akun yang berbeda, memakai jam, dan bukan varian catur biasa di mode Anime. Permainan yang selesai sebelum kedua pemain melangkah tidak dihitung.
- Dua akun yang sama paling banyak 5 permainan peringkat per 24 jam (`MAX_PAIR_GAMES` di `logic.ts`).
- Nilai awal Normal bisa diambil sekali dari nilai Rapid chess.com (`server/chesscom.ts`), sebelum permainan peringkat Normal pertama: paling tinggi 2000, dan akun chess.com-nya punya minimal 10 permainan Rapid. Pemiliknya dibuktikan dengan kode di kolom Location profil chess.com. Data publik chess.com bisa terlambat beberapa jam, jadi kodenya tetap sama selama `AUTH_SECRET` tidak diganti.
- Saat memperbarui yang tayang, pasang server lebih dulu, baru halaman game.

### Akun pemain

Pemain masuk dengan Google atau kode 6 angka lewat email; tidak ada kata sandi yang disimpan. Login email sedang disembunyikan di halaman (`EMAIL_LOGIN` di `src/account.ts`). Akun tidak wajib untuk bermain. Tombol Masuk hanya muncul kalau server punya paling sedikit satu cara masuk.

| Variabel server | Isi |
| --- | --- |
| `PUBLIC_URL` | Alamat publik server. Lokal: `http://localhost:5173/server`, atau `https://...` kalau memakai `.cert/` |
| `GAME_ORIGINS` | Alamat game, dipisah koma, misalnya `https://anichess.fanny.dev` |
| `AUTH_SECRET` | Teks acak panjang, misalnya dari `openssl rand -base64 32` |
| `GOOGLE_CLIENT_ID`, `GOOGLE_CLIENT_SECRET` | Dari Google Cloud Console, jenis Web application |
| `ADMIN_EMAILS` | Email admin, dipisah koma |
| `SMTP_URL`, `MAIL_FROM` | Pengirim kode, misalnya `smtps://pengguna:sandi@host:465` |

Authorized redirect URI di Google: isi `PUBLIC_URL` ditambah `/auth/callback/google`. Untuk uji lokal, taruh `GOOGLE_CLIENT_ID` dan `GOOGLE_CLIENT_SECRET` di `.env.local` (tidak ikut ke git), lalu jalankan `npm run server` dan `npm run dev`.

Tanpa `PUBLIC_URL`, `GAME_ORIGINS`, dan `AUTH_SECRET`, akun mati dan semua orang bermain sebagai tamu. `npm run server` mengisi ketiganya sendiri.

### Pasang di hosting

1. Bangun servernya, lalu unggah `dist-server/index.js` dan `server/package.json` ke satu folder di luar `public`.

```bash
npm run build:server
```

2. Di folder itu jalankan `npm install --omit=dev`, lalu isi `DATABASE_URL` di variabel aplikasi atau file `.env`. Server mendengarkan `127.0.0.1` di `PORT`.
3. Arahkan satu alamat HTTPS (dengan WebSocket) ke aplikasi itu.
4. Isi alamat itu di `.env.production`, jalankan `npm run build`, lalu unggah isi `dist/`.

Tes terhadap PostgreSQL sungguhan: isi `TEST_DATABASE_URL` dengan database kosong, lalu `npm test`.

Folder `supabase/` dan `api/` adalah cadangan versi lama. Aturan ruangan (`logic.ts`) masih dipakai server; jangan pasang ulang ke Supabase, karena tabel di sana belum punya kolom jam.

## Aplikasi Android

Halaman yang sama dibungkus Capacitor (`android/`, `capacitor.config.json`). Butuh JDK 21 ke atas, Gradle, dan Android SDK (platform 37); isi `JAVA_HOME` dan `ANDROID_HOME`.

```bash
npm run apk
```

Hasilnya `android/app/build/outputs/apk/debug/app-debug.apk`, bertanda tangan debug: untuk dicoba sendiri, bukan untuk Play Store. Server online-nya mengikuti `.env.production`. Login Google disembunyikan di aplikasi, karena Google menolak login dari dalam WebView.

## Lain-lain

- Tes: `npm test`
- Data dummy: `npm run demo` menggantikan `npm run server`. Isinya 60 pemain palsu dengan nilai, riwayat, dan teman; semuanya di memori. Akun Anda sendiri disimpan di `node_modules/.cache/demo-accounts.json`, jadi nama dan status masuk tetap setelah server dinyalakan ulang. Masuk dengan akun Google sendiri, atau sebagai `penguji@contoh.test` kalau `EMAIL_LOGIN` dinyalakan (kodenya muncul di terminal): akun baru langsung diberi riwayat dan teman contoh.
- Level bot: `src/levels.ts`
- Tanpa akun pun orang bisa membuat ruangan. Batas per alamat IP ada di `server/app.ts` (40 ruangan per 10 menit); ruangan lama tidak dihapus otomatis.

## Lisensi

Proyek ini menyertakan Stockfish.js yang berlisensi GPLv3. Kalau aplikasinya disebarkan, kode sumbernya perlu ikut disediakan dengan lisensi yang sama.

## Adu kekuatan level bot Anime

```bash
ARENA=1 npx vitest run scripts/arena.test.ts
```

Hasil ditulis ke `arena.txt`.
