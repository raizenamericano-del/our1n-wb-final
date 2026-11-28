# OURIN WEB — experimental Railway edition

Adaptasi sumber Ourin 3.5.6 yang diberikan pengguna, ditambah dashboard pribadi untuk beberapa proses bot dan fitur view-once/downloader dari proyek sebelumnya. **Ini versi eksperimental**, bukan produk resmi Ourin. Fitur-fitur bawaan tetap disertakan sejauh ada di ZIP sumber, tetapi tidak semua fitur dapat dijamin berfungsi; API pihak ketiga, sesi WhatsApp, resource, dan perubahan protokol berpengaruh.

## Yang berubah dari sumber Ourin

- Dashboard dengan password, tambah nomor, kode pairing, status, dan pengaturan untuk setiap sesi. Tiap nomor menjalankan proses Ourin tersendiri dan direktori data sendiri.
- Source `src/connection.js` yang obfuscated hanya diubah jalur import fork `ourin` agar melewati bridge lokal yang meneruskan kode/status ke dashboard. Fork Ourin (`@kaze012/ichigo-baileys`) tetap dipakai untuk koneksi dan fitur bawaan.
- `config.js`: nomor pairing dan owner awal dikosongkan; worker memakai nomor yang dimasukkan pada dashboard sebagai pairing dan owner untuk sesi tersebut. Sejumlah kredensial dan API key pada konfigurasi serta plugin dipindahkan ke environment; lihat `PANDUAN-SECRET.md`. Fitur yang memerlukan key tidak akan bekerja bila key-nya belum diisi.
- Plugin `tomanga.js` diperbaiki path import-nya dan `tts-ondoku.js` diperbaiki import `cheerio`. Plugin `tts-anime.js` **masih gagal dimuat** karena `lib/tts-queue.js` memang tidak ada pada ZIP sumber. Kami tidak mengarang isi file yang hilang. Hasil layanan plugin lain belum diuji satu per satu.
- Data `storage/session/` dan `database/` dari ZIP sumber tidak dimasukkan. Database template `bot/src/database/` direset kecuali settings awal, agar data pengguna/role lama tidak ikut dipakai. Sesuaikan kembali data atau pengaturan lewat bot bila perlu. Identitas dan custom data lama **tidak dimigrasikan otomatis**.
- Fitur tambahan view-once dan downloader memanfaatkan socket Ourin, namun menggunakan helper unduhan tambahan. `.rvo` dan `.dl` tetap milik **plugin Ourin asli**, sedangkan `ambil`, `buka`, `.dlchat` dan otomatis adalah tambahan dashboard. Nama, izin, prefix dan perilaku command bawaan lain tetap mengikuti kode Ourin.
- Temuan scanner Gitleaks yang diketahui telah dihapus atau dipindahkan ke environment. Hasil scan bersih bukan jaminan semua secret atau kode bermasalah sudah terdeteksi; source masih memuat kode obfuscated dan konfigurasi lain. Periksa sebelum upload; jangan commit kredensial, gunakan repository private.

## Deploy baru dari GitHub ke Railway

Pakai **repository dan service baru** untuk percobaan. Jangan menimpa service versi sebelumnya sampai versi ini berhasil diuji. Karena ini sumber yang berbeda, sesi WhatsApp versi VO Web lama **tidak diimpor**; pairing ulang di dashboard baru diperlukan.

1. Extract ZIP. Upload **isi ZIP** ke root repository GitHub baru: `Dockerfile`, `package.json`, `package-lock.json`, `bot/`, `web/`, `public/`, dll. Jangan upload ZIP sebagai satu file. Jangan upload `node_modules`, `.env`, data sesi atau database pribadimu.
2. Railway → New Project → Deploy from GitHub repo → pilih repo. Dockerfile memasang Node.js 24, Python, ffmpeg, yt-dlp dan dependensi Ourin. Build pertama bisa cukup lama dan memerlukan jaringan npm/PyPI/Debian; ukuran image lebih besar dari VO Web.
3. Di Variables isi:

| Variable | Isi |
| --- | --- |
| `DASHBOARD_PASSWORD` | Password kuat minimal 24 karakter |
| `SESSION_SECRET` | String acak lain minimal 32 karakter, berbeda dari password |
| `DATA_DIR` | `/data` |
| `MAX_SESSIONS` | `1` untuk mulai. Opsional, maksimum 5. |
| `MAX_MEDIA_MB` | `50` (opsional) |
| `DOWNLOAD_TIMEOUT` | `180` detik (opsional) |

Untuk membuat nilai acak jalankan `openssl rand -hex 32` dua kali di komputermu. Jangan masukkan secret ke repository. Railway menentukan `PORT` otomatis.

4. Tambahkan **Volume** mount `/data` pada service yang baru. Pastikan `DATA_DIR=/data`. Ini menyimpan konfigurasi daftar sesi dan direktori sesi bot. **Tanpa Volume data dapat hilang saat redeploy.** Pakai hanya **satu replica** untuk service ini.
5. Di Settings → Networking pilih **Generate Domain**, buka domain HTTPS, login, lalu masukkan nomor format `628...` tanpa +. Ourin memuat ratusan plugin per nomor, sehingga kode pairing bisa membutuhkan waktu. Buka WhatsApp → Perangkat tertaut → Tautkan perangkat → Tautkan dengan nomor telepon dan masukkan kode.
6. Lihat status `TERHUBUNG`, kemudian coba perintah Ourin seperti `.menu` dari akun yang punya izin. Tes fitur tambahan dengan media milik sendiri / izin pemilik media.

**Resource penting:** pada tes offline satu proses Ourin mencapai kira-kira **380–410 MB RSS**, belum termasuk dashboard/unduhan dan belum menjadi ukuran puncak. Multi-sesi menjalankan satu proses per nomor, sehingga pemakaian RAM bertambah. Mulai dari `MAX_SESSIONS=1`, pilih resource Railway yang mencukupi, lalu tambah setelah tes. Fitur native atau layanan eksternal bisa memerlukan resource dan izin jaringan tambahan. Railway mengenakan biaya sesuai plan/resource; periksa sebelum deploy.

## Cara menggunakan fitur tambahan

Kirim perintah **dari akun WhatsApp yang dijadikan bot**, dan perhatikan prefix/aturan Ourin pada command bawaannya.

| Perintah / fitur | Tujuan |
| --- | --- |
| Reply `ambil` | Media sekali lihat ke chat diri sendiri, jika tersedia. |
| Reply `buka` | Media ke chat asal, jika tersedia; dapat dilihat orang lain di chat. |
| `.rvo` | Perintah asli Ourin: reply view-once, hasil ke chat asal menurut plugin Ourin. |
| `.dlchat https://...` | Unduh link yang didukung dan kirim ke chat asal. |
| `.dl` / `.aio` | Ikuti fitur downloader asli Ourin (pada sumber ini `.dl` alias `.aio`). |
| Tempel link pada dashboard | Unduh dan kirim ke diri sendiri. |

Fitur otomatis dapat dinyalakan pada kartu dashboard. **View once otomatis** mengirim ke diri sendiri. Untuk **Auto downloader**, dropdown menentukan hasil ke diri sendiri atau chat asal. `Aktif di grup` harus dihidupkan agar pemrosesan otomatis berlaku di grup; jika tujuannya chat asal, semua anggota grup dapat melihat hasil. Pesan reply `ambil`/`buka` terlihat di chat asal. Jangan menganggap pengambilan tidak diketahui pihak lain; hormati privasi dan minta izin.

View-once **belum terbukti bekerja pada semua akun**. Bila WhatsApp memberikan kutipan dengan metadata lebih lengkap, helper akan memprioritaskannya; bila URL hilang tetapi mediaKey dan ID tersedia, helper mencoba re-upload secara eksperimental. Jika mediaKey tidak diberikan, bot tidak bisa mengada-adakan kuncinya, sehingga semua perintah view-once dapat tetap gagal. Buka Aktivitas terbaru untuk detail. Downloader tambahan hanya menerima HTTPS dari TikTok, YouTube, Instagram, Facebook, X, Vimeo, Dailymotion, Reddit, dan SoundCloud; tidak ada jaminan semua link, konten privat, atau semua format berhasil.

## Keterbatasan, pengujian, keamanan

- `npm ci --omit=dev` dari lockfile baru berhasil pada Node 24 di Linux dengan lifecycle scripts aktif (bukan Docker build Railway asli). Mengimpor fork Ourin berhasil. Di sandbox, startup Ourin memuat sekitar 949 plugin dan mencapai kode pairing lewat **soket tiruan** dengan jaringan diblokir. Tes dashboard, persistensi dan routing juga menggunakan data/proses tiruan. Tidak ada tes pairing atau kirim media menggunakan akun WhatsApp sungguhan, dan tidak ada tes deploy ke Railway sungguhan.
- Semua plugin dan fitur bawaan tidak diuji end-to-end. Satu plugin (`tts-anime.js`) gagal karena file sumber hilang; layanan API/kunci publik bisa berubah, kuota habis, atau gagal. Beberapa fitur perlu konfigurasi/kredensial eksternal. Original Ourin memulai scheduler dan komponen lain saat tersambung; periksa pengaturan Ourin sebelum menggunakan akun utama.
- Audit dependensi source asli melaporkan **39 temuan produksi termasuk 2 kritis** saat diperiksa; ini dapat berubah. Tidak dilakukan `npm audit fix --force` karena berpotensi merusak fork dan fitur. Dashboard berpassword bukan isolasi keamanan sempurna; gunakan untuk diri sendiri, batasi akses dan gunakan repo private. Jangan andalkan ini untuk data sensitif.
- Source Ourin berisi modul yang di-obfuscate dan belum diaudit menyeluruh. Menghapus data sesi dari ZIP tidak menghilangkan semua risiko kode, API, atau dependensi. Periksa sebelum deploy.
- Sesi WhatsApp disimpan pada Volume sebagai file yang sensitif dan tidak dienkripsi oleh aplikasi. Siapa pun dengan akses volume dapat mengakses data. Simpan pairing code dan password; hapus perangkat tertaut di WhatsApp jika ingin benar-benar mencabut akses.
- Data Ourin dan dashboard ini terpisah dari versi VO Web lama. Setiap proses memiliki storage sendiri di `/data/instances/<nomor>/`, dengan salinan kode yang diperbarui saat sesi dimulai; `src/database` pada instance dipertahankan. Beberapa plugin pihak ketiga bisa memakai path atau mekanisme global sendiri, sehingga isolasi sempurna untuk semua plugin belum diverifikasi.

## Uji lokal

Perlu Node 24+, npm, Python 3, ffmpeg; bergantung sistem, modul native bisa perlu library/build tools. Langkah:

```
npm ci --omit=dev
cp .env.example .env
# isi password dan secret berbeda yang kuat
npm test
npm start
```

Buka `http://localhost:3000`. Untuk HTTP lokal, jangan set `NODE_ENV=production` karena cookie Secure mengharuskan HTTPS. Untuk Railway pakai Dockerfile. `npm test` memakai data dan socket tiruan; tidak membuktikan media WA nyata berhasil. Jangan mencantumkan `.env` atau file sesi pada issue/screenshot.


## Perbaikan secret scanning

Lihat `PANDUAN-SECRET.md`. Versi ini memindahkan kredensial yang ditemukan scanner ke Railway Variables; sebagian plugin membutuhkan variabel opsional terkait untuk bisa berfungsi. Gitleaks menemukan 0 temuan setelah perubahan, tetapi itu bukan jaminan GitHub/Zip2Repo tidak akan memblokir konten lain. Jangan menonaktifkan secret protection; jika masih diblokir, catat nama file dan jenis secret tanpa membagikan nilainya.
