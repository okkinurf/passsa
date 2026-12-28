# Changelog

Perubahan release terbaru dirangkum di sini. Riwayat versi sebelumnya tersedia di [GitHub Releases](https://github.com/okkinurf/passsa/releases).

## [Belum dirilis]

### Dokumentasi

- PassSa kini terbit sebagai rilis biasa, bukan lagi development preview. Peringatan bahwa keamanannya belum diaudit secara independen tetap berlaku.

## [0.4.0] - 2026-12-28

### Ditambahkan

- Credential dapat dipasangkan dengan item Authenticator. Detail credential menampilkan kode 2FA pasangannya (tersembunyi sampai dibuka), sisa waktunya, dan tombol salin. Pasangan ikut tersimpan di backup terenkripsi, tetapi tidak di CSV.

### Diubah

- Kode 2FA di daftar dan Quick Access selalu tampil sebagai `*** ***`. Kode tetap dapat disalin, dan dapat dibaca di detail Authenticator.

### Diperbaiki

- Hitung mundur kode 2FA di daftar kini berjalan setiap detik; sebelumnya berhenti sampai daftar digambar ulang.

### Keamanan

- Dependensi npm untuk pengembangan (electron, undici, tar, cross-spawn, minimatch, semver, glob, fast-uri) dan crate `cookie` diperbarui ke versi yang ditambal; `npm audit` kini melaporkan 0 kerentanan.

### Dokumentasi

- README dan batas yang diketahui kini menjelaskan keadaan aplikasi saat ini, termasuk pembuat password dan 2FA.

## [0.3.1] - 2026-12-25

### Diperbaiki

- Windows: jendela terminal kosong tidak lagi ikut terbuka saat PassSa dijalankan.
- Menutup jendela utama kini benar-benar mengakhiri PassSa, sehingga aplikasi dapat dibuka kembali tanpa harus dihentikan lewat Task Manager.

## [0.3.0] - 2026-12-25

### Diubah

- Tampilan disegarkan: daftar item berupa baris rata dengan garis tipis, ikon aksi redup sampai baris disorot, bintang favorit berwarna emas, dan isi vault tampil sebagai satu panel.
- Sidebar lebih ringkas: "Credential" menjadi tombol utama dan tombol buat lainnya berdampingan, sehingga navigasi tidak terpotong pada jendela pendek.
- Tema gelap memakai abu gelap yang lembut, latar dialog netral, dan bagian Pengaturan tampil sebagai kartu. Quick Access mengikuti gaya yang sama.
- Form masuk disederhanakan: logo, tab Masuk/Daftar, dua kolom isian berbentuk kotak, dan satu tombol. Penanda tab aktif yang sebelumnya hanya garis tipis diperbaiki.

### Diperbaiki

- PassSa versi Tauri tidak lagi terbuka dua kali; membuka ulang aplikasi menampilkan jendela yang sudah ada.
- Tombol salin kunci setup 2FA kembali berfungsi pada versi Tauri.
- Pesan kesalahan dari backend (misalnya nama kategori ganda atau endpoint S3 tidak valid) kini tampil apa adanya pada versi Tauri, bukan pesan umum.
- Membuka credential dari Quick Access tidak lagi gagal; jendela utama ditampilkan dan Quick Access ditutup. Galat tersembunyi saat mengganti tema ikut hilang.
- Vault menolak simpanan yang akan menimpa perubahan dari proses PassSa lain, sehingga item tidak hilang diam-diam.

## [0.2.1] - 2026-10-04

### Keamanan

- Menangani enam temuan CodeQL berprioritas tinggi: membatasi detail sensitif pada log, memvalidasi host dan path URL secara tepat, serta mengamankan parsing directive CSP.
- Meng-escape karakter khusus dan baris baru pada sel tabel Markdown untuk mencegah injeksi baris.

### CI dan release

- Memisahkan signing Windows ke GitHub Environment khusus `main`; build pull request tetap unsigned dan tidak menerima secret sertifikat.
- Memvalidasi tag, versi, commit sumber, kelengkapan paket lintas platform, dan signature Windows sebelum aset release dipublikasikan.
- Menambahkan checksum SHA-256 otomatis dan mematok GitHub Actions ke commit SHA.
- Menambahkan pemeriksaan CodeQL untuk GitHub Actions, JavaScript, dan Rust.
- Memperbarui dependensi `@electron/asar` ke v4 dan menetapkan Node.js minimum 22.12 untuk tool release.
- Menyegarkan dokumentasi README dan panduan maintainer.

## [0.2.0] - 2026-10-04

### Added

- Desktop Tauri v2 untuk Windows, macOS Apple Silicon, dan Linux.
- Vault untuk credential, secure notes, authenticator TOTP, Quick Access, kategori, tags, favorit, dan pencarian.
- Sinkronisasi snapshot terenkripsi opsional melalui Google Drive atau Amazon S3/S3-compatible.
- Tema, pilihan metode login, dan pemeriksaan versi aplikasi.
- Paket Windows NSIS, macOS DMG ARM64, Linux AppImage dan deb, serta checksum SHA-256.

### Security and compatibility

- Paket Tauri tidak membawa bypass login atau fixture vault development.
- Profil Tauri terpisah dari profil Electron sebelumnya; migrasi otomatis tidak dilakukan.
- Installer Windows memakai sertifikat self-signed. Paket macOS belum ditandatangani/notarized.
- Ini development preview yang belum menjalani audit keamanan independen.
