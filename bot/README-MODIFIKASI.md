> **Catatan paket Ourin Web:** dokumen berikut adalah catatan modifikasi sumber sebelum integrasi. Versi Ourin Web memindahkan sejumlah API key ke environment, menghapus sesi lama, serta mengubah koneksi dan plugin; tidak semua pernyataan di bawah berlaku untuk paket ini. Lihat README utama.

# modifikasi ourin Deluxe

Sumber: SC OURIN DELUXE PREMIUM 3.5.6 LICENSE FIX yang diberikan pengguna.

## Batas perubahan

Hanya menghilangkan kebutuhan verifikasi lisensi untuk startup, menghapus auto-join grup/auto-follow saluran, dan menyesuaikan perintah startup untuk Linux/Pterodactyl.

**Tidak mengganti Baileys, tidak mengosongkan API key/token, tidak mengganti nama bot/owner, dan tidak mengubah menu/generator stiker/downloader.** Kredensial dan konfigurasi yang sudah ada pada sumber tetap dipertahankan; gunakan hanya kredensial yang memang diizinkan pemiliknya. Jangan membagikan file konfigurasi atau sesi login ke publik.

## Empat file asli yang diubah

1. `index.js`: loader verifikasi nomor/lisensi diganti dengan isi core asli yang didekripsi dari paket ini, bukan memakai core versi bot lain. Blok pencatatan/grant lisensi pada core dihilangkan; alur fitur lain tetap mengikuti core asli.
2. `src/connection.js`: dihapus guard grant lisensi dan seluruh blok auto-action yang mengikuti saluran serta masuk grup otomatis setelah koneksi terbuka. Bagian lain dipertahankan dalam bentuk obfuscation aslinya, bukan diformat ulang massal.
3. `src/handler.js`: dihapus pemuatan dan pemanggilan pendeteksi link auto-join grup.
4. `package.json`: hanya `scripts.start`, dari perintah Windows menjadi `node index.js`. Seluruh spesifikasi dependensi/engine/script lain dipertahankan.

Satu file asli dihapus: `plugins/owner/autojoingc.js`, agar fitur pendeteksi auto-join tidak dapat diaktifkan kembali lewat command.

Perintah **manual** owner seperti `.join` dan `.addsewa` tetap dipertahankan. Command ini hanya berjalan ketika pengguna berwenang memerintahkannya.

**1.229 file asli lainnya identik byte-per-byte**, termasuk `config.js`, `package-lock.json`, dan semua plugin lain. Bukti checksum ada di `MODIFICATION-MANIFEST.json`. Dokumen dan berkas tes ditambahkan terpisah.

Entri `license` dalam `config.js` dan resource core/seal asli sengaja tidak diedit atau dibuang, untuk menjaga sumber/konfigurasi tetap utuh. Entry point baru tidak memanggil loader sealed maupun server lisensi tersebut. Tidak diperlukan key/grant lisensi untuk melewati startup bot yang dimodifikasi.

## Baileys bawaan tetap

```
ourin: npm:@kaze012/ichigo-baileys@^1.0.3
```

Lockfile asli mengunci paket tersebut ke **1.0.3**. Import fork asli ini berhasil pada pengujian Node 24. Tidak diganti dengan Baileys resmi maupun fork lain.

## Pterodactyl

1. Pilih image **Node.js 24**. Deklarasi minimum asli di package tetap `>=22.0.0`; pengujian paket ini memakai Node 24.22.3.
2. Ekstrak **isi** folder ZIP ke `/home/container`. Pastikan `index.js`, `config.js`, `package.json`, `src`, dan `plugins` langsung berada di root server.
3. Atur nomor owner/bot dan pilihan pairing di `config.js` seperti penggunaan bot asal. Tidak ada nomor/identitas yang diubah oleh modifikasi ini.
4. Jalankan `npm ci` untuk menggunakan lockfile asli. Bila panel hanya menyediakan `npm install`, perintah tersebut juga mengikuti konfigurasi paket. Jangan memakai `npm audit fix --force`, karena dapat mengganti dependensi di luar batas modifikasi ini.
5. Startup command: **`node index.js`**. `npm start` juga menjalankannya.
6. Selesaikan pairing/QR melalui console dan perangkat tertaut WhatsApp. Jalankan satu proses bot per sesi.

`node_modules` dan lingkungan pengujian tidak dibundel. Paket native gambar/video dapat memerlukan dukungan library/binary pada image panel serta akses internet saat instalasi. Tidak dilakukan login menggunakan akun WhatsApp pengguna.

## Temuan penting dari sumber asli

Pengujian loader menemukan **tiga kegagalan plugin yang sama pada ZIP asli maupun hasil modifikasi**:

- `plugins/ai/tomanga.js`: mengimpor `plugins/lib/ourin-nexray.js` yang tidak ditemukan di sumber.
- `plugins/tts/tts-anime.js`: mengimpor `lib/tts-queue.js` yang tidak ditemukan di sumber.
- `plugins/tts/tts-ondoku.js`: meminta default export `cheerio`, sedangkan versi terpasang tidak menyediakannya.

Ketiganya **tidak diperbaiki/diubah**, mengikuti permintaan agar hanya lisensi dan auto-join yang disentuh. Ini bukan klaim bahwa semua fitur sumber bebas error. API pihak ketiga dan tampilan klien WhatsApp juga tidak diuji satu per satu.

## Uji ulang

Sesudah instalasi, pada Node 24:

```
node --test --test-force-exit tests/modification.test.mjs
```

Script `npm test` bawaan sengaja tidak diganti. Ringkasan hasil ada di `HASIL-UJI.md`.
