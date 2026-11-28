# Jika upload GitHub tertolak karena secret

Versi ini telah menghapus nilai yang dideteksi oleh pemindaian Gitleaks dari config dan plugin, tanpa mengubahnya menjadi bentuk tersembunyi. Kredensial layanan yang terdeteksi dipindahkan ke environment (Railway Variables). **Scan bersih bukan jaminan GitHub/Zip2Repo tidak akan mendeteksi secret lain**, karena pola mereka berbeda dan sebagian source di-obfuscate. Jangan mematikan push protection.

1. Extract ZIP ini dan buat **repository baru**, lalu push isinya. Repository baru penting jika percobaan sebelumnya sudah sempat membuat beberapa commit, karena menghapus isi file di commit terbaru tidak menghapus secret dari riwayat Git. Hapus repo percobaan lama bila tidak diperlukan atau bersihkan riwayatnya dengan benar.
2. Buat service Railway dari repo baru. Isi Variables wajib: `DASHBOARD_PASSWORD` (min. 24 karakter), `SESSION_SECRET` (min. 32 karakter dan beda dari password), `DATA_DIR=/data`. Buat Volume mount `/data` dan pilih satu replica.
3. Variabel berikut **opsional**; hanya dibutuhkan untuk fitur tertentu. Isi menggunakan key milik sendiri atau key yang memang diizinkan pemiliknya, langsung di Railway Variables—**jangan ditaruh dalam repository**:

| Variabel | Digunakan oleh |
| --- | --- |
| `GEMINI_API_KEY`, `GOOGLE_API_KEY`, `GROQ_API_KEY` | Pengaturan AI/Google pada config |
| `LOLHUMAN_API_KEY`, `NEOXR_API_KEY`, `FGSI_API_KEY`, `BETABOTZ_API_KEY`, `COVENANT_API_KEY`, `ONLYM_API_KEY`, `OBSCURA_API_KEY`, `FIREFLY_API_KEY`, `CUKI_API_KEY` | Layanan API pada config Ourin |
| `VERCEL_TOKEN`, `DIGITALOCEAN_TOKEN` | Integrasi provider masing-masing |
| `PTERO_1_APIKEY` dan `PTERO_1_CAPIKEY` | Integrasi panel Pterodactyl server 1; untuk server 2–5 ganti angka |
| `GENCIPTA_API_KEY` | Plugin pencarian Pinterest |
| `DISCORD_STALK_SITEKEY` | Plugin stalk Discord; public site key juga sempat terdeteksi scanner |
| `PASTEBIN_API_KEY` | Plugin Pastebin |
| `TOPMEDIA_API_KEY`, `HDVID_API_KEY` | Scraper terkait |
| `TIKTOK_COMMENTS_API_KEY` atau `RAPIDAPI_KEY` | Plugin gachapreset |
| `YOUTUBE_ANDROID_API_KEY`, `YOUTUBE_IOS_API_KEY`, `YOUTUBE_VR_API_KEY` | Klien YouTube pada plugin play2; tidak menjamin kompatibilitas layanan. |

**Tanpa variabel opsional**, bot dan dashboard dapat mulai, tetapi fitur terkait bisa gagal. Downloader otomatis dashboard memakai yt-dlp sendiri dan tidak membutuhkan key play2 tersebut. Fitur Ourin lainnya mungkin memiliki kebutuhan konfigurasi yang belum teridentifikasi; kode obfuscated tidak seluruhnya dapat diaudit.

Jika file ZIP atau repo lama pernah tersebar dan memuat kredensial pribadi, anggap kredensial tersebut sudah terpapar: cabut/rotasi di penyedia terkait, periksa perangkat tertaut WhatsApp, dan jangan kirim nilai token ke orang lain. Jika upload baru masih gagal, ambil screenshot detail yang menyebut **nama file dan jenis deteksi saja**; sensor semua nilai key, token dan kode pairing.
