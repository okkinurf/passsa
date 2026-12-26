<div align="center">

<picture>
  <source media="(prefers-color-scheme: dark)" srcset="docs/assets/passsa-logo-dark.png" />
  <img src="src/assets/passsa-logo-cropped.png" alt="Logo PassSa" width="130" />
</picture>

# PassSa

**Pengelola password desktop yang menyimpan data di komputer Anda sendiri.**

Terenkripsi, tanpa akun cloud, untuk Windows, macOS, dan Linux.

![Versi](https://img.shields.io/github/v/release/okkinurf/passsa?include_prereleases&label=rilis)
![Tauri v2](https://img.shields.io/badge/Tauri-v2-24C8DB?logo=tauri&logoColor=white)
![Windows, macOS, Linux](https://img.shields.io/badge/desktop-Windows%20%7C%20macOS%20%7C%20Linux-3569a8)

[Unduh](#unduh) · [Mulai memakai](#mulai-memakai) · [Fitur](#fitur) · [Keamanan](#keamanan) · [Untuk pengembang](#untuk-pengembang)

<picture>
  <source media="(prefers-color-scheme: dark)" srcset="docs/screenshots/daftar-item-gelap.png" />
  <img src="docs/screenshots/daftar-item.png" alt="Daftar item di vault PassSa" width="760" />
</picture>

<sub>Semua akun pada gambar adalah data contoh.</sub>

</div>

> [!WARNING]
> PassSa masih **development preview** dan belum diaudit keamanan oleh pihak independen. Jangan jadikan satu-satunya tempat menyimpan password penting, dan buat backup terenkripsi sebelum mencoba.

## Unduh

Versi terbaru: **[0.3.1](https://github.com/okkinurf/passsa/releases/tag/v0.3.1)** · [Apa yang berubah](CHANGELOG.md)

| Sistem operasi | Paket | Yang perlu diketahui |
| --- | --- | --- |
| Windows x64 | [Installer `.exe`](https://github.com/okkinurf/passsa/releases/download/v0.3.1/PassSa_0.3.1_x64-setup.exe) | Memakai sertifikat self-signed, jadi SmartScreen dapat menampilkan peringatan. |
| macOS Apple Silicon | [Disk image `.dmg`](https://github.com/okkinurf/passsa/releases/download/v0.3.1/PassSa_0.3.1_aarch64.dmg) | Belum ditandatangani atau dinotarisasi. Mac Intel belum didukung. |
| Linux x64 | [AppImage](https://github.com/okkinurf/passsa/releases/download/v0.3.1/PassSa_0.3.1_amd64.AppImage) · [`.deb`](https://github.com/okkinurf/passsa/releases/download/v0.3.1/PassSa_0.3.1_amd64.deb) | Memerlukan layanan Secret Service yang aktif. |

Installer Windows 0.3.1 sudah dicoba langsung. Paket macOS dan Linux baru diuji lewat build otomatis.

<details>
<summary><b>Memeriksa keaslian file unduhan</b></summary>

Unduh juga [SHA256SUMS.txt](https://github.com/okkinurf/passsa/releases/download/v0.3.1/SHA256SUMS.txt), jalankan perintah sesuai sistem operasi, lalu cocokkan hasilnya dengan baris bernama file yang sama.

```powershell
# Windows
(Get-FileHash .\PassSa_0.3.1_x64-setup.exe -Algorithm SHA256).Hash.ToLowerInvariant()
```

```bash
# macOS
shasum -a 256 PassSa_0.3.1_aarch64.dmg

# Linux
sha256sum PassSa_0.3.1_amd64.AppImage
```

Tanda tangan self-signed **bukan** verifikasi penerbit oleh lembaga sertifikat publik. Jangan mengabaikan peringatan sistem operasi sebelum memeriksa sumber dan checksum.

</details>

## Mulai memakai

1. **Pasang** paket untuk sistem operasi Anda. Untuk AppImage, jalankan dulu `chmod +x PassSa_0.3.1_amd64.AppImage`.
2. **Buat akun lokal.** Akun ini hanya ada di komputer Anda, tidak didaftarkan ke server mana pun.
3. **Tambahkan item** pertama: login, secure note, atau kode authenticator.
4. **Buat backup** `.passsa` dari Pengaturan dan simpan di tempat terpisah.

<picture>
  <source media="(prefers-color-scheme: dark)" srcset="docs/screenshots/masuk-gelap.png" />
  <img src="docs/screenshots/masuk.png" alt="Form masuk PassSa" width="300" />
</picture>

## Fitur

| | |
| --- | --- |
| **Vault** | Login, secure note, custom field, kategori, grup, tag, favorit, riwayat, recycle bin, dan pencarian. |
| **Authenticator** | Menyimpan kunci TOTP terenkripsi, menampilkan kode berjalan, dan menyalinnya dengan sekali klik. |
| **Quick Access** | Tekan `Alt + Shift + P` untuk mencari dan menyalin credential selama PassSa terbuka. |
| **Cara masuk** | Password, password + TOTP, atau buka langsung di perangkat pribadi. |
| **Backup** | Ekspor dan impor file `.passsa` terenkripsi. CSV tersedia, tetapi isinya tidak terenkripsi. |
| **Sinkronisasi** | Opsional dan manual, melalui Google Drive atau Amazon S3/S3-compatible. |
| **Tampilan** | Mode terang, gelap, atau ikut sistem, sepuluh warna aksen, dan opasitas jendela. |
| **Pembaruan** | Memberi tahu bila ada versi baru. Pemasangan tetap Anda lakukan sendiri. |

### Belum tersedia

- Windows Hello, autofill browser, dan minimize-to-tray.
- Kunci otomatis saat layar dikunci atau perangkat sleep.
- Sinkronisasi otomatis di latar belakang.

Menutup jendela utama mengakhiri aplikasi. Daftar lengkapnya ada di [batas yang diketahui](KNOWN-LIMITS.md).

## Keamanan

- **Enkripsi vault:** AES-256-GCM. Password akun diverifikasi dengan hash `scrypt`.
- **Kunci perangkat:** disimpan di penyimpanan aman sistem operasi.
- **Kunci otomatis:** vault terkunci setelah 5 menit tanpa aktivitas.
- **Clipboard:** nilai yang disalin dibersihkan setelah 30 detik bila belum diganti.
- **Sinkronisasi:** hanya snapshot terenkripsi yang dikirim. Penyedia cloud tetap dapat melihat sebagian metadata file.
- **Buka langsung:** mempermudah akses di perangkat tersebut. Jangan aktifkan di komputer yang dipakai bersama.

Pengguna versi Electron lama: data tidak dipindahkan atau dihapus otomatis. Pindahkan vault melalui backup `.passsa`.

Paket Linux membawa `glib 0.18.5` yang terkena RUSTSEC-2024-0429. PassSa tidak memanggil bagian yang bermasalah, tetapi dependensinya **belum** ditambal; [rinciannya di sini](KNOWN-LIMITS.md#data-dan-keamanan).

Menemukan kerentanan? Laporkan secara privat sesuai [kebijakan keamanan](SECURITY.md), jangan lewat issue publik.

## Untuk pengembang

PassSa memakai Tauri v2 (Rust) sebagai aplikasi desktop, dengan backend Node.js dan antarmuka HTML/CSS/JavaScript.

**Prasyarat:** Node.js 22.12 atau lebih baru, Rust stable, dan [prasyarat Tauri v2](https://v2.tauri.app/start/prerequisites/) untuk sistem operasi Anda. Linux juga memerlukan libsecret dan Secret Service.

```bash
git clone https://github.com/okkinurf/passsa.git
cd passsa
npm ci
npm run tauri:dev
```

| Perintah | Kegunaan |
| --- | --- |
| `npm run tauri:dev` | Menjalankan aplikasi dalam mode pengembangan. |
| `npm test` | Menjalankan unit test. |
| `npm run qa:full` | Menjalankan seluruh pemeriksaan sebelum mengirim perubahan. |
| `npm run tauri:build` | Membuat installer di `src-tauri/target/release/bundle/`. |

`npm start` masih menjalankan runtime Electron lama, bukan aplikasi terbaru.

### Dokumentasi

- **Kode:** [arsitektur](docs/ARCHITECTURE.md) · [migrasi Tauri v2](docs/TAURI_V2_MIGRATION.md) · [fitur keamanan](docs/SECURITY_FEATURES.md)
- **Sinkronisasi:** [Google Drive](docs/GOOGLE_OAUTH_SETUP.md) · [Amazon S3](docs/S3_SYNC_SETUP.md)
- **Rilis:** [proses rilis dan penandatanganan](docs/RELEASING.md) · [changelog](CHANGELOG.md)
- **Runtime lama:** [autofill browser](docs/AUTOFILL_SETUP.md)

### Kontribusi

[Laporan bug](https://github.com/okkinurf/passsa/issues) dan pull request dipersilakan. Baca [panduan kontribusi](CONTRIBUTING.md) dan [kode etik](CODE_OF_CONDUCT.md) dulu, dan jangan pernah menyertakan vault, token, atau password.

### Pengembangan

PassSa dikembangkan dengan bantuan **GPT-6 Luna (OpenAI)**. Model digunakan sebagai asisten selama proses pembuatan aplikasi; perubahan tetap diperiksa melalui test otomatis dan build CI lintas platform.

## Lisensi

Repository ini belum memiliki file lisensi. Hak penggunaan ulang, modifikasi, dan distribusi kode belum dinyatakan melalui lisensi open-source.
