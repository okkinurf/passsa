# Batas yang diketahui

Halaman ini mencatat perilaku penting yang belum tersedia atau batas dukungan saat ini. Periksa juga [GitHub Releases](https://github.com/okkinurf/passsa/releases) karena cakupan paket bisa berubah per versi.

## Platform dan packaging

- Release Tauri saat ini menyediakan Windows x64, macOS Apple Silicon (ARM64), dan Linux x64. Installer macOS Intel belum diterbitkan.
- macOS belum ditandatangani atau notarized. Windows memakai sertifikat self-signed; keduanya dapat memicu peringatan keamanan sistem operasi.
- Linux memerlukan layanan Secret Service/libsecret aktif untuk penyimpanan kunci OS. AppImage dan `.deb` adalah paket Linux yang saat ini diterbitkan; RPM belum tersedia.

## Fitur desktop Tauri

- Windows Hello/biometrik, browser autofill/Native Messaging, dan minimize-to-tray masih terbatas pada runtime kompatibilitas Electron; belum tersedia di Tauri.
- Menutup jendela utama mengakhiri aplikasi. Karena belum ada ikon tray, pintasan Quick Access hanya aktif selama PassSa terbuka.
- Vault terkunci otomatis setelah 5 menit tanpa aktivitas, tetapi belum terkunci otomatis saat layar dikunci atau perangkat masuk mode sleep; perilaku itu baru ada di runtime Electron.
- Sinkronisasi cloud bersifat opsional dan dilakukan manual, bukan sinkronisasi latar belakang.
- Pemeriksaan versi memberi tahu pengguna dan mengarah ke halaman release; aplikasi tidak mengunduh atau memasang update secara diam-diam.
- Login langsung hanya mengurangi langkah membuka vault pada profil perangkat tersebut. Jangan gunakan pada akun OS atau perangkat yang dipakai bersama.

## Data dan keamanan

- Tauri dan Electron menyimpan profil di lokasi terpisah. Tidak ada migrasi otomatis; ekspor dan impor melalui backup `.passsa` diperlukan bila ingin memindahkan data.
- Google Drive memerlukan konfigurasi OAuth Desktop Client ID. Credential cloud dan token pengguna tidak boleh dimasukkan ke source atau issue.
- CSV berisi plaintext; gunakan hanya bila diperlukan dan hapus salinan ekspor dengan aman setelah pemindahan.
- PassSa belum diaudit keamanan oleh pihak independen. Jangan jadikan development preview sebagai satu-satunya penyimpanan credential kritis.
- Linux membawa dependency transitif runtime `glib 0.18.5` melalui GTK/Tauri. RustSec [RUSTSEC-2024-0429](https://rustsec.org/advisories/RUSTSEC-2024-0429.html) menandai iterator string `VariantStrIter` pada `glib <0.20.0` sebagai unsound. `glib >=0.20` belum kompatibel dengan dependency GTK 0.18 yang dipakai Tauri v2; memaksakan override versi akan merusak resolusi/build Linux. Source PassSa dan source dependency Rust yang terkunci tidak memanggil API rentan tersebut; test guard mencegah pemakaiannya di source PassSa. Alert Dependabot saat ini berstatus dismissed dengan alasan `not_used`—artinya API rentan tidak dipakai, **bukan bahwa versi dependency Linux sudah ditambal**. Tinjau ulang dan upgrade saat Tauri/Wry menyediakan stack GTK dengan `glib >=0.20`; sampai itu tersedia, risiko spesifik ini terbatas pada jalur Linux.

Perubahan pada batas di atas harus memperbarui dokumen ini bersamaan dengan perubahan fitur atau pipeline yang mengangkat batas tersebut.
