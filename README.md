# DrainScope — Web GIS Kondisi Drainase dan Titik Genangan

**DrainScope** adalah aplikasi Sistem Informasi Geografis (SIG) berbasis web untuk memvisualisasikan jaringan drainase, persebaran titik genangan, dan area survei di Kota Pekanbaru. Aplikasi ini dilengkapi analisis kedekatan menggunakan **Buffer Analysis** dan **Spatial Overlay** untuk membantu menyusun prioritas pemeriksaan saluran drainase.

**Project mata kuliah:** Sistem Informasi Geografis  
**Institusi:** Politeknik Caltex Riau  
**Kelompok:** 4 — Kelas 3 TI B  
**Repository:** https://github.com/berlindiachica/DrainScope

## 1. Teknologi yang Digunakan

- **HTML, CSS, dan JavaScript** — struktur, desain, dan interaksi website.
- **Vite** — server pengembangan dan proses build.
- **OpenLayers** — peta interaktif dan visualisasi layer spasial.
- **OpenStreetMap** — peta dasar (*basemap*).
- **Turf.js** — perhitungan buffer dan pengujian kedekatan spasial.
- **GeoJSON** — format isi dataset spasial, disimpan dengan ekstensi `.json`.

## 2. Dataset yang Digunakan

Aplikasi memuat tiga dataset dari folder `public/data/`:

| File | Geometri | Jumlah | Keterangan |
| --- | --- | ---: | --- |
| `drainase.json` | LineString | 5 | Jaringan drainase; semua tercatat dalam kondisi **Buruk** |
| `titik_genangan.json` | Point | 30 | Titik genangan: **10 Rendah**, **15 Sedang**, dan **5 Tinggi** |
| `wilayah.json` | Polygon | 5 | Area survei, **bukan** batas administrasi Kota Pekanbaru secara keseluruhan |

Data tersebut dipakai sebagai data survei dalam project. Informasi mengenai sumber, metode pengumpulan, dan verifikasi lapangan perlu dicantumkan secara terpisah dalam laporan apabila digunakan sebagai temuan penelitian.

**Atribut yang digunakan aplikasi:**

| Layer | Atribut |
| --- | --- |
| Drainase | `Name`, `Lokasi`, `Kondisi`, `Masalah`, `Lebar_m`, `Kedalaman` |
| Titik genangan | `Name`, `Lokasi`, `Kategori`, `tinggi_genangan_cm`, `tanggal_survei` |
| Area survei | `Name`, `Kecamatan`, `Kelurahan`, `Luas_km2` |

Ketiga file harus berstruktur GeoJSON `FeatureCollection` dan menggunakan koordinat longitude–latitude **EPSG:4326 (WGS 84)** agar terbaca sesuai konfigurasi aplikasi.

## 3. Fitur Website

### Beranda (`index.html`)

- Menampilkan ringkasan jumlah saluran drainase, titik genangan, dan area survei.
- Menampilkan diagram donat distribusi kondisi drainase yang dihitung dari JSON.
- Menyediakan navigasi menuju Peta Interaktif dan Analisis Spasial.
- Menampilkan informasi project dan anggota kelompok.

### Peta Interaktif (`peta.html`)

- Menampilkan tiga layer: **Line (drainase)**, **Point (genangan)**, dan **Polygon (area survei)**.
- Checkbox untuk menampilkan atau menyembunyikan setiap layer secara terpisah.
- Filter **khusus titik genangan** berdasarkan kategori `Semua`, `Rendah`, `Sedang`, dan `Tinggi`.
- Simbol titik dibedakan berdasarkan kategori dan ukurannya mengikuti atribut tinggi genangan.
- Garis drainase diberi warna berdasarkan kondisi; data yang digunakan saat ini seluruhnya **Buruk**.
- Popup menampilkan atribut asli objek yang diklik.
- Penghitung jumlah **saluran**, **titik sesuai filter**, dan **area** yang sedang ditampilkan.
- Tombol **Reset tampilan** untuk mengembalikan filter, visibilitas layer, dan posisi peta.

### Analisis Spasial (`analisis.html`)

- Mengambil saluran drainase dengan atribut `Kondisi = Buruk`.
- Membentuk zona buffer dengan pilihan radius **50, 100, 200, atau 300 meter**.
- Mengidentifikasi titik genangan yang berada di dalam minimal satu buffer dengan *spatial overlay / point-in-polygon*.
- Menampilkan jumlah saluran yang dianalisis, titik **di dalam buffer**, dan titik **di luar buffer**.
- Menyusun daftar **prioritas pemeriksaan per saluran drainase**, berdasarkan banyaknya titik genangan di sekitar masing-masing saluran; jumlah kategori Tinggi dan Sedang dipakai sebagai pengurut tambahan ketika jumlah titik sama.
- Menampilkan visualisasi buffer, drainase, area survei, dan titik genangan pada peta.

**Catatan perhitungan:** Setiap titik dihitung **sekali** dalam total titik di dalam buffer, meskipun masuk ke lebih dari satu zona. Pada daftar prioritas **per saluran**, titik yang sama dapat dihitung pada beberapa saluran jika memang berada di dalam masing-masing buffer. Oleh karena itu, jumlah pada semua baris prioritas tidak selalu sama dengan jumlah titik unik.

Analisis ini menunjukkan **kedekatan spasial dan indikasi prioritas pemeriksaan**, bukan bukti penyebab genangan atau model prediksi risiko banjir. Radius buffer adalah pilihan parameter analisis, bukan standar teknis yang telah divalidasi.

## 4. Struktur Folder

```text
DrainScope/
├── index.html
├── peta.html
├── analisis.html
├── src/
│   ├── style.css
│   ├── common.js
│   ├── home.js
│   ├── map.js
│   └── analysis.js
├── public/
│   ├── assets/
│   │   ├── mark.svg
│   │   └── watershed.svg
│   └── data/
│       ├── drainase.json
│       ├── titik_genangan.json
│       └── wilayah.json
├── package.json
├── package-lock.json
├── vite.config.js
└── README.md
```

**Fungsi file utama:** `common.js` memuat dataset dan fungsi bersama; `home.js` mengatur statistik Beranda; `map.js` mengatur peta, filter, popup, serta penghitung layer; `analysis.js` menjalankan buffer dan penyusunan prioritas; `style.css` mengatur desain responsif ketiga halaman.

## 5. Instalasi dan Menjalankan Project

**Prasyarat:** Node.js dan npm sudah terinstal.

1. Clone repository atau buka folder project di VS Code:

   ```bash
   git clone https://github.com/berlindiachica/DrainScope.git
   cd DrainScope
   ```

2. Instal dependensi:

   ```bash
   npm install
   ```

3. Jalankan server pengembangan:

   ```bash
   npm run dev
   ```

4. Buka alamat `Local` yang muncul pada terminal, umumnya `http://localhost:5173/`.

Gunakan server Vite, bukan membuka file HTML langsung melalui `file:///`, karena aplikasi memuat dataset menggunakan `fetch()` dan modul dari npm.

## 6. Alur Penggunaan

1. Masuk ke **Beranda** untuk melihat ringkasan data.
2. Buka **Peta Interaktif** untuk mengaktifkan atau menonaktifkan layer dan memfilter kategori titik genangan.
3. Klik objek pada peta untuk melihat detail atributnya.
4. Buka **Analisis Spasial**, pilih radius buffer, lalu klik **Jalankan analisis**.
5. Perhatikan jumlah titik di dalam dan di luar buffer serta urutan prioritas pemeriksaan saluran.

## 7. Pengujian Fungsional

- [ ] Beranda menampilkan **5 drainase**, **30 titik genangan**, dan **5 area survei**.
- [ ] Diagram donat menunjukkan seluruh saluran yang tercatat berkondisi **Buruk**.
- [ ] Checkbox ketiga layer mengubah tampilan peta dan penghitung sesuai visibilitasnya.
- [ ] Filter titik menampilkan **10 Rendah**, **15 Sedang**, atau **5 Tinggi**.
- [ ] Popup Point, Line, dan Polygon menampilkan atribut yang sesuai tanpa menumpuk.
- [ ] Tombol Reset mengembalikan filter, checkbox, dan posisi peta.
- [ ] Analisis berjalan untuk radius **50, 100, 200, dan 300 meter**.
- [ ] Jumlah titik di dalam buffer + di luar buffer selalu **30**.
- [ ] Jumlah titik unik di dalam buffer tidak berkurang ketika radius diperbesar.
- [ ] Daftar prioritas berubah mengikuti radius yang dipilih jika hasil perhitungan memang berbeda.
- [ ] Tidak ada error JavaScript pada Console browser (`F12`).

Untuk pelaporan akademik, hasil analisis buffer sebaiknya dibandingkan dengan perhitungan di perangkat SIG lain, misalnya QGIS atau ArcGIS.

## 8. Build Produksi

```bash
npm run build
npm run preview
```

Periksa folder `dist/` setelah build. Pastikan ketiga halaman (`index.html`, `peta.html`, dan `analisis.html`) tersedia sebelum deployment; halaman tambahan memerlukan pengaturan *multi-page input* yang sesuai pada konfigurasi Vite.

## 9. Troubleshooting

| Masalah | Pemeriksaan |
| --- | --- |
| `npm` tidak dikenali | Instal Node.js atau buka ulang terminal |
| Dependensi `ol` atau `@turf/*` tidak ditemukan | Jalankan `npm install` pada folder project |
| Dataset gagal dimuat / 404 | Pastikan file `.json` berada di `public/data/` dan nama sesuai `src/common.js` |
| Peta kosong atau objek tidak sesuai lokasi | Periksa geometri GeoJSON dan koordinat EPSG:4326 |
| Peta dasar tidak muncul | Periksa koneksi internet untuk tile OpenStreetMap |
| Filter tidak bereaksi | Periksa ID `point-filter` pada HTML dan kode `map.js`, lalu lihat Console (`F12`) |
| Hasil analisis kosong | Periksa atribut `Kondisi`, geometri LineString, dan pilihan radius |

## 10. Anggota Kelompok

**Kelompok 4 — Kelas 3 TI B, Politeknik Caltex Riau**

| Nama | NIM |
| --- | --- |
| Berlindi Achica Tama | 2455301038 |
| Aima Rahman | 2455301015 |
| Dhaivina Salsabila | 2455301045 |
| Nadini Ledyana | 2455301134 |

## 11. Referensi Teknologi

- [OpenLayers](https://openlayers.org/)
- [Turf.js](https://turfjs.org/)
- [Vite](https://vite.dev/)
- [OpenStreetMap](https://www.openstreetmap.org/) — © OpenStreetMap contributors

---

**DrainScope** dikembangkan sebagai project akademik Sistem Informasi Geografis untuk mendukung visualisasi data drainase dan analisis kedekatan titik genangan.
