# Todolist

Dicatat 2027-01-02. Nomor 1 selesai (lokal, belum tayang); sisanya belum dikerjakan.

## 1. Cari lawan: ganti ke bot setelah 2 menit

Keputusan: untuk sekarang, hasil lawan bot tidak mengubah Elo.

- [x] Kalau 2 menit belum ketemu lawan, server mengeluarkan pemain dari antrean, lalu permainan lawan bot dimulai.
- [x] Level bot dipilih dari nilai Elo pemain di mode itu (Normal dan Anime terpisah).
- [x] Batas Elo: di bawah 900 Pemula, 900 Mudah, 1100 Sedang, 1400 Sulit, 1700 Master.
- [x] Tamu dan pemain tanpa nilai memakai level Sedang.
- [x] Beri tahu pemain bahwa lawannya bot dan Elo tidak berubah.
- [x] Jam catur untuk lawan bot (sekarang jam hanya ada di permainan online).

## 2. Chat

Keputusan:

- Chat global hanya bisa ditulis pemain yang sudah punya akun.
- Pesan dihapus otomatis secara berkala: chat global setelah 3 hari, chat pribadi setelah 14 hari.

Yang dikerjakan:

- [ ] Chat pribadi dengan teman, bisa dipakai sebelum bermain.
- [ ] Chat di lobby room, antara pemilik room dan tamu. Usulan: tidak disimpan, hilang saat room ditutup.
- [ ] Chat global.
- [ ] Jadwal hapus pesan lama di server.
- [ ] Tanda pesan belum dibaca.
- [ ] Batas panjang pesan dan batas kirim beruntun.
- [ ] Pesan dari pemain yang diblokir tidak tampil; pemain yang dibanned tidak bisa menulis.
- [ ] Laporkan pesan. Isi pesan yang dilaporkan disalin ke laporan, supaya admin tetap bisa membacanya setelah pesan aslinya terhapus.
- [ ] Admin bisa menghapus pesan.
- [ ] Hapus akun ikut menghapus pesannya.
- [ ] Perbarui halaman Privasi dan Ketentuan, termasuk lama penyimpanan pesan.

## 3. Mini game

Keputusan: ada empat mini game, dan levelnya terbuka berurutan.

| Mini game | Versi |
|---|---|
| Checkmate Puzzle | Normal dan Anime |
| Knight's Tour | satu versi, kudanya Zoro |
| Endgame Challenge | catur Normal |
| Find the Best Move | catur Normal |

### Dipakai bersama

- [ ] Halaman Mini game berisi empat pilihan dan kemajuan masing-masing.
- [ ] Layar pilih level: selesai, terbuka, dan terkunci.
- [ ] Tombol ulangi, petunjuk, dan lanjut ke level berikutnya.
- [ ] Kemajuan tersimpan di perangkat, dan di akun kalau sudah masuk.
- [ ] Soal tiap mini game disimpan di satu berkas data, supaya level baru mudah ditambah.
- [ ] Tes otomatis memeriksa semua soal, termasuk yang ditambahkan nanti.

### Peringkat mini game

Keputusan: mini game juga punya peringkat. Cara menghitungnya di bawah masih usulan.

- [ ] Peringkat terpisah untuk tiap mini game; Checkmate Puzzle Normal dan Anime juga terpisah.
- [ ] Urutan: level selesai terbanyak. Kalau sama, total waktu terbaik yang paling singkat.
- [ ] Waktu terbaik tiap level disimpan, jadi level lama bisa diulang untuk memperbaiki waktu.
- [ ] Memakai petunjuk tetap membuka level berikutnya, tetapi menambah waktu 30 detik.
- [ ] Hanya pemain yang punya akun yang masuk peringkat. Kemajuan tamu ikut tersimpan saat masuk akun, tanpa catatan waktu.
- [ ] Server memeriksa jawaban dan menghitung waktunya sendiri, supaya nilai tidak bisa dipalsukan dari browser.
- [ ] Tampil di halaman Peringkat sebagai tab Mini game, dengan posisi pemain sendiri.
- [ ] Tidak memengaruhi Elo. Pemain yang dibanned tidak tampil.
- [ ] Hapus akun ikut menghapus catatannya.

### Checkmate Puzzle

Pemain mencari skakmat dalam 1 sampai 3 langkah.

Kedua versi:

- [ ] Pilihan versi Normal atau Anime, dengan kemajuan terpisah.
- [ ] Level urut dari skakmat 1 langkah, lalu 2, lalu 3.
- [ ] Langkah lain yang sama cepatnya tetap diterima.

Versi Normal:

- [ ] Aturan catur biasa. Stockfish memastikan skakmatnya pasti ada dalam jumlah langkah itu.

Versi Anime:

- [ ] Karakter dan aturan mode Anime. Jurus dan energi bisa menjadi bagian dari jawaban.
- [ ] Tiap soal menentukan karakter, energi, dan jurus yang siap dipakai.
- [ ] Pemeriksa soal memakai aturan game sendiri, karena Stockfish tidak mengenal jurus.
- [ ] Jurus yang hasilnya acak tidak dipakai di soal, supaya jawabannya selalu pasti.

### Endgame Challenge

Pemain mendapat posisi akhir dan harus menang dengan beberapa bidak saja.

- [ ] Level dari yang mudah (Ratu dan Raja) sampai yang sulit (Pion, atau dua Gajah).
- [ ] Lawannya bot level tertinggi, supaya kemenangan tidak didapat dari kesalahan lawan.
- [ ] Mesin catur memastikan posisinya memang bisa dimenangkan.
- [ ] Gagal kalau seri atau kalah.

### Knight's Tour

Zoro menjadi kudanya dan harus melewati semua kotak tanpa mengunjungi kotak yang sama dua kali.

- [ ] Memakai gambar karakter Zoro yang sudah ada, dan bergerak seperti kuda biasa tanpa jurus.
- [ ] Level dari papan kecil (5x5) sampai papan penuh 8x8, dengan kotak awal berbeda.
- [ ] Tiap level dipastikan punya jalan keluar, karena tidak semua ukuran dan kotak awal bisa diselesaikan.
- [ ] Nomor urut di kotak yang sudah dilewati, tombol mundur satu langkah, dan tanda saat buntu.

### Find the Best Move

Pemain memilih langkah terbaik dari beberapa pilihan, dengan timer.

- [ ] Empat pilihan langkah per soal, satu jawaban benar.
- [ ] Mesin catur memastikan jawaban benar jelas lebih baik dari tiga pilihan lain.
- [ ] Timer makin pendek di level tinggi. Waktu habis berarti level diulang.
- [ ] Setelah menjawab, tampilkan alasan langkah itu terbaik.

### Jumlah level

Checkmate Puzzle Normal mengikuti permintaan awal; yang lain masih usulan.

| Mini game | Level awal |
|---|---|
| Checkmate Puzzle Normal | 100 |
| Checkmate Puzzle Anime | 30 |
| Find the Best Move | 50 |
| Endgame Challenge | 20 |
| Knight's Tour | 20 |

## Ditunda dari sebelumnya

- [x] Judul anime disingkat jadi tiga huruf.
- [ ] Ganti nama karakter (harus selesai sebelum terbit di Play Store).
- [ ] Buat ulang APK dengan gambar karakter baru.
- [ ] Perbarui situs yang sedang tayang.

## Urutan yang disarankan

1. Lawan bot setelah 2 menit: paling kecil dan langsung terasa.
2. Halaman Mini game dan Checkmate Puzzle Normal: menjadi dasar untuk mini game lain.
3. Knight's Tour, Endgame Challenge, lalu Find the Best Move.
4. Peringkat mini game: setelah bentuk levelnya tetap.
5. Checkmate Puzzle Anime: butuh pemeriksa soal sendiri.
6. Chat: butuh penyimpanan pesan, jadwal hapus, dan moderasi.
