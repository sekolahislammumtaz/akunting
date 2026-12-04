# Analisis Mendalam & Bagan Utama RKAS Sekolah Islam Mumtaz (TA 2026/2027)

Dokumen ini berisi hasil analisis mendalam terhadap berkas `REVISI MUMTAS RKAS 2026-2027.xlsx` milik Sekolah Islam Mumtaz (Yayasan Munazarah, Bandar Lampung), pemisahan struktur pendapatan dan pengeluaran, bagan utama, hasil audit dua tahap beserta perbaikannya, serta rancangan Bagan Akun (*Chart of Accounts* / COA) sebagai dasar pembangunan aplikasi akuntansi.

---

## 1. Ringkasan Eksekutif & Struktur Berkas

Berkas `REVISI MUMTAS RKAS 2026-2027.xlsx` terdiri atas **32 sheet** (30 sheet aktif/terlihat dan 2 sheet tersembunyi):

| Kelompok Sheet | Daftar Sheet | Keterangan |
| :--- | :--- | :--- |
| **Ringkasan Utama** | `RAPBS` | Rekapitulasi utama RKAS TA 2026/2027 yang merujuk langsung ke 28 sheet lampiran. |
| **Pendapatan (6 Lampiran)** | `SPP1`, `Seragam1`, `Formulir 1`, `Uang DPF1`, `Pembinaa,Peng Diri1`, `Buku Paket1` | Rincian proyeksi penerimaan uang sekolah untuk **100 siswa** (63 siswa SMP + 37 siswa SMA). |
| **Pengeluaran (22 Lampiran)** | `Gaji1`, `ATK1`, `Listrik1`, `Telepon Internet1`, `Konsumsi1`, `Transport Dinas1`, `BPJS Tenaga Kerja1`, `Konsumsi Rapat1`, `Kebersihan1`, `Iuaran1`, `Peng Diri1`, `Pelatihan1`, `P Seragam1`, `Cetakan1`, `Sarana1`, `Seragam Guru`, `P UKS1`, `Lingkungan1`, `UAS1`, `Promosi1`, `Pajak`, `Akomodasi & Perawatan` | Rincian rencana belanja operasional, SDM, kesiswaan, sarana prasarana, serta pajak dan perawatan. |
| **Sheet Referensi / Sisa Template** | `Rincian RAPBS ` (terlihat), `Rincian RAPBS` (tersembunyi), `BB RINCI JAN-DES` (tersembunyi) | `Rincian RAPBS ` berisi kop *TK Islam Nazhirah* (sisa templat realisasi). `Rincian RAPBS` berisi draf lama. `BB RINCI JAN-DES` berisi Buku Besar Yayasan Munazarah periode Jan-Des 2025 yang memuat standar **Kode Akun 4 digit** (`1110`, `4111-4115`, `6221-6246`). |

### Ringkasan Keuangan: Tertulis vs Hasil Koreksi Audit

Dalam sheet `RAPBS`, pendapatan dihitung dalam dua skenario: **100% (Bruto/Target Penuh)** dan **85% (Proyeksi Konservatif/Realisasi)**. Hasil audit menemukan dua galat rumus penjumlahan pada lampiran pendapatan (`SPP1` dan `Seragam1`) yang menghilangkan pendapatan sebesar **Rp 231.000.000** (pada skenario 100%) atau **Rp 196.350.000** (pada skenario 85%).

| Metrik Keuangan | Tertulis di `RAPBS` (Sebelum Koreksi) | Setelah Koreksi Audit | Selisih Koreksi |
| :--- | ---: | ---: | ---: |
| **Total Pendapatan (100% / Bruto)** | Rp 1.283.700.000 | **Rp 1.514.700.000** | +Rp 231.000.000 |
| **Total Pendapatan (85% / Konservatif)** | Rp 1.091.145.000 | **Rp 1.287.495.000** | +Rp 196.350.000 |
| **Total Pengeluaran (Anggaran 100%)** | Rp 1.186.826.076 | **Rp 1.186.826.076** | Rp 0 |
| **Surplus / (Defisit) Skenario 100%** | +Rp 96.873.924 | **+Rp 327.873.924** | +Rp 231.000.000 |
| **Surplus / (Defisit) Skenario 85%** | **-Rp 95.681.076 (Defisit)** | **+Rp 100.668.924 (Surplus)** | +Rp 196.350.000 |

---

## 2. Bagan Utama RKAS & Alur Akuntansi (Mermaid)

Bagan berikut memetakan arsitektur utama arus kas dan struktur anggaran Sekolah Islam Mumtaz TA 2026/2027 (menggunakan angka **Setelah Koreksi Audit**).

```mermaid
flowchart TD
    RKAS["RKAS Sekolah Islam Mumtaz TA 2026/2027<br/>100 Siswa: 63 SMP + 37 SMA"]

    RKAS --> INC["PENDAPATAN (4xxx)<br/>Bruto 100%: Rp 1.514.700.000<br/>Konservatif 85%: Rp 1.287.495.000"]
    RKAS --> EXP["PENGELUARAN (6xxx / Capex)<br/>Total Anggaran: Rp 1.186.826.076"]
    RKAS --> SUR["SURPLUS BERSIH<br/>Skenario 100%: Rp 327.873.924<br/>Skenario 85%: Rp 100.668.924"]

    INC --> I1["4111 SPP (53,12%)<br/>100%: Rp 804.600.000"]
    INC --> I2["4112 Peng. Pendidikan (20,76%)<br/>100%: Rp 314.400.000"]
    INC --> I3["4113 DPF (19,59%)<br/>100%: Rp 296.700.000"]
    INC --> I4["4115 Seragam Siswa (5,55%)<br/>100%: Rp 84.000.000"]
    INC --> I5["4114 Formulir Pendaftaran (0,99%)<br/>100%: Rp 15.000.000"]
    INC --> I6["4115 Buku Paket (0,00%)<br/>Rp 0 (Volume belum diisi)"]

    EXP --> E1["Klaster 1: SDM & Gaji (48,85%)<br/>Gaji 13 Bln + BPJS: Rp 579.740.576"]
    EXP --> E2["Klaster 2: Sarana & Aset / Capex (21,03%)<br/>Sarana Prasarana: Rp 249.558.000"]
    EXP --> E3["Klaster 3: Kesiswaan & Akademik (15,10%)<br/>Peng. Diri, Pelatihan, Cetakan, UAS, UKS: Rp 179.167.000"]
    EXP --> E4["Klaster 4: Operasional, Utilitas & Perawatan (12,30%)<br/>Listrik, Akomodasi, ATK, Telp/Net, Kebersihan, dll: Rp 146.000.500"]
    EXP --> E5["Klaster 5: Promosi, Pajak & Seragam Guru (2,73%)<br/>Promosi, Pajak Reklame, Seragam Guru: Rp 32.360.000"]
```

---

## 3. Pemisahan Bagian Pendapatan (Penerimaan Sekolah)

Basis siswa pada RKAS TA 2026/2027 adalah **100 siswa** yang terdiri atas:
- **Jenjang SMP (63 siswa):** Kelas 7 (21 siswa), Kelas 8 (21 siswa), Kelas 9 (21 siswa: 16 reguler, 5 beasiswa/keringanan).
- **Jenjang SMA (37 siswa):** Kelas 10 (20 siswa: 18 reguler, 2 beasiswa penuh), Kelas 11 (6 siswa: 4 reguler, 2 keringanan), Kelas 12 (11 siswa: 8 reguler, 3 keringanan).

### 3.1 Rekapitulasi Pendapatan (Tertulis vs Koreksi)

| No | Lampiran / Sheet | Pos Pendapatan | Kode Akun (BB) | Tertulis di `RAPBS` (100%) | Koreksi Audit (100%) | Koreksi Audit (85%) | Porsi (100%) | Status Data |
| :---: | :--- | :--- | :---: | ---: | ---: | ---: | ---: | :--- |
| 1 | `SPP1` | SPP (12 Bulan) | `4111` | Rp 615.600.000 | **Rp 804.600.000** | **Rp 683.910.000** | 53,12% | **Koreksi** (Kelas 7 tidak masuk SUM) |
| 2 | `Pembinaa,Peng Diri1` | Pengembangan Pendidikan (2 Sem) | `4112` | Rp 314.400.000 | Rp 314.400.000 | Rp 267.240.000 | 20,76% | Valid |
| 3 | `Uang DPF1` | Dana Pengembangan Fasilitas (DPF) | `4113` | Rp 296.700.000 | Rp 296.700.000 | Rp 252.195.000 | 19,59% | Valid |
| 4 | `Seragam1` | Baju Seragam (6 Setel) | `4115` | Rp 42.000.000 | **Rp 84.000.000** | **Rp 71.400.000** | 5,55% | **Koreksi** (SMA tidak masuk SUM) |
| 5 | `Formulir 1` | Formulir Pendaftaran (50 siswa) | `4114` | Rp 15.000.000 | Rp 15.000.000 | Rp 12.750.000 | 0,99% | Valid |
| 6 | `Buku Paket1` | Buku Paket | `4115` | Rp 0 | Rp 0 | Rp 0 | 0,00% | Volume kosong (hanya harga satuan) |
| | | **TOTAL PENDAPATAN** | | **Rp 1.283.700.000** | **Rp 1.514.700.000** | **Rp 1.287.495.000** | **100,00%** | |

### 3.2 Rincian Pendapatan per Komponen

1. **SPP (`SPP1`)**
   - Kelas 7 (21 siswa x Rp 750.000 x 12 bln) = **Rp 189.000.000** *(terlewat dari rumus `=SUM(I14:I28)`)*
   - Kelas 8 (21 siswa x Rp 750.000 x 12 bln) = Rp 189.000.000
   - Kelas 9 (16 x Rp 700.000 + 2 x Rp 350.000 + 1 x Rp 100.000 + 2 x Rp 0) x 12 bln = Rp 144.000.000
   - Kelas 10 (18 x Rp 750.000 + 2 x Rp 0) x 12 bln = Rp 162.000.000
   - Kelas 11 (4 x Rp 750.000 + 2 x Rp 375.000) x 12 bln = Rp 45.000.000
   - Kelas 12 (8 x Rp 750.000 + 3 x Rp 100.000) x 12 bln = Rp 75.600.000
2. **Pengembangan Pendidikan (`Pembinaa,Peng Diri1`)** - dibayar 2 semester per tahun:
   - Kelas 7 (21 x Rp 1.700.000 x 2) = Rp 71.400.000
   - Kelas 8 (21 x Rp 1.700.000 x 2) = Rp 71.400.000
   - Kelas 9 (18 x Rp 1.650.000 x 2, 3 beasiswa) = Rp 59.400.000
   - Kelas 10 (18 x Rp 1.800.000 x 2, 2 keringanan) = Rp 64.800.000
   - Kelas 11 (6 x Rp 1.750.000 x 2) = Rp 21.000.000
   - Kelas 12 (8 x Rp 1.650.000 x 2, 3 beasiswa) = Rp 26.400.000
3. **DPF (`Uang DPF1`)**: Siswa baru SMP (21 x Rp 7.700.000 = Rp 161.700.000) + SMA (18 x Rp 7.500.000 = Rp 135.000.000, ditambah 2 beasiswa).
4. **Seragam (`Seragam1`)**: SMP (21 x Rp 2.000.000 = Rp 42.000.000) + SMA (20 x Rp 2.100.000 = **Rp 42.000.000** *(terlewat dari rumus `=SUM(G14:G15)`)*).
5. **Formulir (`Formulir 1`)**: 50 calon siswa x Rp 300.000 = Rp 15.000.000.
6. **Buku Paket (`Buku Paket1`)**: Harga satuan terisi (Rp 715.700 s.d. Rp 1.271.300), namun volume siswa kosong sehingga total Rp 0.

---

## 4. Pemisahan Bagian Pengeluaran (Belanja Sekolah)

Total pengeluaran pada `RAPBS` berjumlah **Rp 1.186.826.076** yang tersebar ke dalam **22 pos anggaran**. Dalam `RAPBS`, kolom `No Acc` menggunakan kode internal 1 digit (`1`, `2`, `3`, `4`, `5`, dan kosong), sedangkan pada Buku Besar (`BB RINCI JAN-DES`) setiap pos sudah memiliki Kode Akun 4 digit (`6221` s.d. `6242`).

### 4.1 Tabel Lengkap Pengeluaran (Diurutkan dari Nominal Terbesar)

| No (`RAPBS`) | Pos Pengeluaran | Sheet Lampiran | `No Acc` (`RAPBS`) | Kode Akun (BB) | Anggaran Tahunan | Porsi (%) | Catatan Audit |
| :---: | :--- | :--- | :---: | :---: | ---: | ---: | :--- |
| 1 | Gaji Guru & Karyawan (13 orang x 13 bln) | `Gaji1` | `1` | `6221` | Rp 542.780.576 | 45,73% | Total tahunan valid; total bulanan (`H28`) kurang baris 27 |
| 15 | Sarana dan Prasarana | `Sarana1` | `4` | `6235` | Rp 249.558.000 | 21,03% | Termasuk Capex besar (Lapangan Rp 100 jt, Sumur Bor Rp 20 jt, Floor/Atap Rp 20 jt, AC Rp 20 jt, Bangku Rp 18,2 jt, Kamar mandi Rp 15 jt) |
| 11 | Pengembangan Diri | `Peng Diri1` | `5` | `6231` | Rp 144.418.000 | 12,17% | Kajian Rp 40 jt, Wisuda Rp 16,05 jt, Sanlat Ganjil Rp 14,86 jt, Outbond Rp 13,5 jt, Eskul Rp 18 jt, Field Trip Rp 9,15 jt, dll. |
| 3 | Listrik | `Listrik1` | `1` | `6223` | Rp 48.000.000 | 4,04% | Rp 4.000.000/bulan x 12 (historis 2025 rata-rata Rp 1,47 jt/bln) |
| 22 | Akomodasi & Perawatan | `Akomodasi & Perawatan` | *(kosong)* | `6242` | Rp 37.240.000 | 3,14% | Cat kantor + jasa Rp 24 jt, perawatan lain Rp 10 jt, servis AC Rp 3,24 jt |
| 7 | BPJS Tenaga Kerja & Kesehatan | `BPJS Tenaga Kerja1` | `1` | `6227` | Rp 36.960.000 | 3,11% | Kesehatan (15 org) Rp 25,2 jt + Ketenagakerjaan (7 org) Rp 11,76 jt |
| 12 | Pelatihan Guru | `Pelatihan1` | `5` | `6232` | Rp 23.000.000 | 1,94% | Peng. Diri Guru Rp 15 jt, IHT Kurikulum Rp 6 jt, Tahsin Rp 2 jt |
| 20 | Promosi | `Promosi1` | `1` / `3` | `6240` | Rp 21.600.000 | 1,82% | Inkonsistensi `No Acc` (`1` di col I, `3` di col N); Baliho Rp 10 jt, Medsos Rp 5 jt |
| 4 | Telepon & Internet | `Telepon Internet1` | `1` | `6224` | Rp 13.340.000 | 1,12% | Starlink Rp 9,12 jt + Indihome Rp 4,2 jt + Masa aktif Rp 20 rb |
| 9 | Kebersihan | `Kebersihan1` | `1` | `6229` | Rp 10.116.000 | 0,85% | Cairan fogging Rp 4 jt + perlengkapan & bahan kebersihan Rp 6,116 jt |
| 2 | ATK | `ATK1` | `1` | `6222` | Rp 9.669.000 | 0,81% | HVS F4 Rp 2,6 jt, Fotokopi Rp 1,5 jt, Map Rp 1,24 jt, dll. |
| 6 | Transport Dinas | `Transport Dinas1` | `1` | `6226` | Rp 8.900.000 | 0,75% | Pengawas, Monev, MKKS, MGMP, Subrayon, Operator, BOS |
| 14 | Barang Cetakan | `Cetakan1` | `5` | `6234` | Rp 8.555.000 | 0,72% | Rapor Portofolio Rp 4,51 jt, Kertas Rapor Rp 1,2 jt, Foto, Goodie bag, dll. |
| 21 | Pajak | `Pajak` | *(kosong)* | `6241` | Rp 8.300.000 | 0,70% | Hanya Pajak Reklame Rp 8,3 jt; Pajak Mobil/Motor/PBB Rp 0 |
| 5 | Konsumsi | `Konsumsi1` | `1` | `6225` | Rp 7.400.000 | 0,62% | Galon Rp 4,62 jt (11 bln), Kopi Rp 1,92 jt, Gula, Teh, Air mineral |
| 10 | Iuran | `Iuaran1` | `1` | `6230` | Rp 7.148.500 | 0,60% | MKKS, FKKS, BOS (63 SMP & 37 SMA), PGRI, MGMP, Tali kasih |
| 8 | Rapat Dinas Guru | `Konsumsi Rapat1` | `1` | `6228` | Rp 3.167.000 | 0,27% | Rakor, rapat semester, supervisi/monev, pengawas internal, RAPBS |
| 19 | UH, UTS, UAS | `UAS1` | `5` | `6239` | Rp 2.694.000 | 0,23% | Soal MKKS/US + Aplikasi Candy Rp 1,5 jt (poin e-ujian Rp 1,275 jt terpisah) |
| 16 | Seragam Guru | `Seragam Guru` | `2` | `6236` | Rp 2.460.000 | 0,21% | Jubah, Kemeja, Koko, Jas, Seragam baru |
| 18 | Sumbangan Lingkungan | `Lingkungan1` | `1` | `6238` | Rp 1.020.000 | 0,09% | Bensin potong rumput Rp 300 rb (`F16*12` abaikan vol 6) + Roundup Rp 720 rb |
| 17 | Biaya UKS | `P UKS1` | `5` | `6237` | Rp 500.000 | 0,04% | Obat-obatan & P3K |
| 13 | Seragam Siswa | `P Seragam1` | `2` | `6233` | Rp 0 | 0,00% | Kuantitas terisi (21 SMP + 20 SMA), namun harga beli kosong |
| | **TOTAL PENGELUARAN** | | | | **Rp 1.186.826.076** | **100,00%** | |

---

## 5. Hasil Audit Ulang 2 Kali & Daftar Perbaikan

Pengecekan ulang dilakukan dalam dua tahap: **Tahap 1 (Audit Rumus & Konsistensi Lintas Sheet)** dan **Tahap 2 (Audit Kelayakan Akuntansi & Logika Data)**.

### 5.1 Temuan Audit Tahap 1 (Galat Rumus & Referensi Excel)

| Prioritas | Lokasi Sel | Temuan Masalah | Dampak Angka | Perbaikan yang Harus Dilakukan |
| :---: | :--- | :--- | :--- | :--- |
| **KRITIS** | `SPP1!I29` & `SPP1!J29` | Rumus `=SUM(I14:I28)` dan `=SUM(J14:J28)` **melewatkan baris 12 dan 13 (Kelas 7: 21 siswa)**. | Pendapatan kurang catat **Rp 189.000.000** (100%) / **Rp 160.650.000** (85%). | Ubah menjadi `=SUM(I12:I28)` dan `=SUM(J12:J28)`. |
| **KRITIS** | `Seragam1!G18` | Rumus `=SUM(G14:G15)` **melewatkan baris 16 (Seragam SMA: 20 siswa x Rp 2,1 jt)**. | Pendapatan kurang catat **Rp 42.000.000** (100%) / **Rp 35.700.000** (85%). | Ubah menjadi `=SUM(G14:G17)` (dan `H18` menjadi `=SUM(H14:H17)`). |
| **TINGGI** | `RAPBS!P36` | Muncul galat **`#REF!`** pada rumus `=SUM(P35:P37)` di tabel rekap samping (`O10:Q45`). | Tabel rekap kategori di kanan `RAPBS` rusak dan berisi angka *hardcoded* versi lama. | Hapus atau ganti tabel rekap samping dengan rumus `=SUMIF($I$10:$I$31, O10, $L$10:$L$31)`. |
| **SEDANG** | `Gaji1!H28` | Rumus `=SUM(H15:H26)` **melewatkan baris 27 (Abi Imam: Rp 2.670.000/bln)**. | Total gaji bulanan tertulis Rp 39.082.352, seharusnya Rp 41.752.352. (Total tahunan `I28` sudah benar karena `=SUM(I15:I27)`). | Ubah `H28` menjadi `=SUM(H15:H27)`. |
| **SEDANG** | `RAPBS!I29` vs `N29` | Pos **Promosi** memiliki `No Acc` = `1` di kolom I, tetapi `3` di kolom N. Pos **Pajak** (`I30`) & **Akomodasi** (`I31`) tidak memiliki `No Acc`. | Pengelompokan biaya per kategori di `RAPBS` tidak konsisten. | Tetapkan kode akun standar (`6240`, `6241`, `6242`) atau seragamkan kategori di kedua kolom. |
| **RENDAH** | `Transport Dinas1!G33` | Rumus `=SUM(G13:G31)` melewatkan baris 32 (`MGMP SMA`). Selain itu, `G24:G25` (*hardcoded* 25.000 padahal harga 20.000) dan `H30` (`=G30*12` padahal Vol=4). | Total perbulan di `G33` kurang Rp 80.000; potensi selisih `H30` Rp 160.000. | Ubah `G33` ke `=SUM(G13:G32)`, perbaiki `G24:G25` ke `=F24`, dan verifikasi frekuensi `H30`. |
| **RENDAH** | `Listrik1!H16` & `RAPBS!L12` | `RAPBS!L12` merujuk `Listrik1!H13`, sedangkan `Listrik1!H16` (`=SUM(H13:H14)`) tidak mencakup baris 15. | Tidak ada selisih angka saat ini (baris 14-15 bernilai 0), tetapi rawan galat jika baris baru diisi. | Arahkan `RAPBS!L12` ke `Listrik1!H16` dan ubah `H16` menjadi `=SUM(H13:H15)`. |
| **RENDAH** | `Lingkungan1!G16`, `UAS1!R01`, `Promosi1!R01` | `G16` memakai `=F16*12` (mengabaikan `E16` = 6). Judul `UAS1` dan `Promosi1` masih tertulis `SUMBANGAN LINGKUNGAN`. | Salah baca label sheet; potensi salah hitung bensin potong rumput. | Perbaiki judul sheet `UAS1` & `Promosi1`, serta klarifikasi satuan `G16`. |

### 5.2 Temuan Audit Tahap 2 (Kelayakan Akuntansi & Celah Bisnis untuk Aplikasi)

1. **Ketidakseimbangan Pendapatan vs HPP Barang (Seragam & Buku Paket):**
   - Pendapatan **Seragam Siswa** dianggarkan Rp 84.000.000, namun Pengeluaran **Seragam Siswa (`P Seragam1`)** bernilai **Rp 0** karena harga beli belum diisi. Dalam aplikasi akuntansi, ini akan menghasilkan margin semu 100% jika HPP seragam tidak dicatat.
   - **Buku Paket (`Buku Paket1`)** memiliki daftar harga jual per kelas, tetapi volume kosong (Rp 0) dan tidak ada sheet pengeluaran pengadaan buku paket.
2. **Pencampuran Belanja Operasional (Opex) dan Belanja Modal (Capex):**
   - Di `Sarana1` (Rp 249.558.000), item aset tetap bernilai besar (Lapangan Rp 100 jt, Sumur Bor Rp 20 jt, Floor/Atap Rp 20 jt, AC Rp 20 jt, Kamar Mandi Rp 15 jt, Keramik Rp 10 jt, Bangku Rp 18,2 jt) digabung dengan barang habis pakai (baterai AA/AAA, lampu LED, sarung tangan latex). Aplikasi akuntansi wajib memisahkan **Aset Tetap (`12xx`)** dari **Beban Perlengkapan/Pemeliharaan (`6xxx`)**.
3. **Klasifikasi Akun Salah di Buku Besar Lama (`BB RINCI JAN-DES`):**
   - `6246 Kasbon Guru & Karyawan` dan `6243 Pembelian Aktiva` sebelumnya berkode kepala `6xxx` (Beban). Dalam standar akuntansi yang benar, **Kasbon** adalah **Piutang Karyawan (`113x` / Aset Lancar)**, sedangkan **Pembelian Aktiva** adalah **Aset Tetap (`12xx`)**.
4. **Proyeksi 85% vs 100% di `RAPBS`:**
   - `RAPBS!F33` membandingkan Pendapatan 100% dengan Pengeluaran 100%. Di sisi lain, kolom 85% menunjukkan kebutuhan pengendalian kas: sebelum koreksi, 85% menyebabkan defisit -Rp 95,68 juta; setelah koreksi, 85% tetap surplus +Rp 100,67 juta. Aplikasi perlu menyediakan fitur **Anggaran vs Realisasi** dan **Proyeksi Kolektibilitas**.
5. **Penggajian 13 Bulan (`Gaji1`):**
   - Setiap pegawai dikalikan `13` (12 bulan gaji + 1 bulan THR). Aplikasi akuntansi sebaiknya memisahkan akun **Gaji Pokok/Tunjangan Bulanan** dan **THR (`13th month`)** agar pelaporan arus kas bulanan tidak terdistorsi.

---

## 6. Rancangan Bagan Akun (*Chart of Accounts*) untuk Aplikasi Akunting

Struktur kode akun 4-5 digit berikut menggabungkan tradisi kode akun Yayasan Munazarah (`BB RINCI JAN-DES`) dengan standar akuntansi yayasan pendidikan (ISAK 35 / PSAK 45) agar siap dipakai di database aplikasi akuntansi:

| Kode | Nama Akun | Tipe Akun | Saldo Normal | Pemetaan dari RKAS / BB |
| :--- | :--- | :--- | :---: | :--- |
| **1000** | **ASET** | **Header** | **Debit** | |
| 1110 | Bank BSI Mumtaz / Rekening BOP | Aset Lancar (Kas/Bank) | Debit | `BB: 1110` |
| 1111 | Kas Tunai Mumtaz (Petty Cash) | Aset Lancar (Kas/Bank) | Debit | `BB: 1111` |
| 1120 | Piutang SPP & Tagihan Siswa | Aset Lancar (Piutang) | Debit | Baru (untuk siswa menunggak / selisih 85%) |
| 1130 | Piutang / Kasbon Guru & Karyawan | Aset Lancar (Piutang) | Debit | Koreksi dari `BB: 6246` |
| 1140 | Persediaan Seragam & Buku Paket | Aset Lancar (Persediaan) | Debit | Baru (stok seragam/buku sebelum terjual) |
| 1210 | Tanah & Bangunan / Renovasi Besar | Aset Tetap (Capex) | Debit | `Sarana1` (Lapangan, Sumur Bor, Kamar Mandi, Floor/Atap) |
| 1220 | Peralatan, Mesin & Furnitur Sekolah | Aset Tetap (Capex) | Debit | `Sarana1` (AC, Bangku Meja, CCTV, Mikroskop, Printer) |
| **2000** | **LIABILITAS (KEWAJIBAN)** | **Header** | **Kredit** | |
| 2110 | Utang Usaha / Vendor | Liabilitas Jangka Pendek | Kredit | Baru |
| 2120 | Pendapatan Diterima di Muka (SPP/DPF) | Liabilitas Jangka Pendek | Kredit | Baru (jika siswa bayar di muka) |
| 2130 | Utang Pajak & BPJS | Liabilitas Jangka Pendek | Kredit | Baru |
| **3000** | **ASET NETO (EKUITAS YAYASAN)** | **Header** | **Kredit** | |
| 3100 | Aset Neto Tidak Terikat (Saldo Yayasan) | Ekuitas | Kredit | Saldo awal & akumulasi surplus |
| 3200 | Surplus / (Defisit) Tahun Berjalan | Ekuitas | Kredit | `RAPBS!F35` |
| **4000** | **PENDAPATAN** | **Header** | **Kredit** | |
| 4111 | Pendapatan SPP (SMP & SMA) | Pendapatan Operasional | Kredit | `SPP1` (`BB: 4111`) |
| 4112 | Pendapatan Pengembangan Pendidikan | Pendapatan Operasional | Kredit | `Pembinaa,Peng Diri1` (`BB: 4112`) |
| 4113 | Pendapatan DPF (Dana Peng. Fasilitas) | Pendapatan Operasional | Kredit | `Uang DPF1` (`BB: 4113`) |
| 4114 | Pendapatan Formulir Pendaftaran | Pendapatan Operasional | Kredit | `Formulir 1` (`BB: 4114`) |
| 4115 | Pendapatan Seragam Siswa | Pendapatan Unit/Lain | Kredit | `Seragam1` (`BB: 4115`) |
| 4116 | Pendapatan Buku Paket | Pendapatan Unit/Lain | Kredit | `Buku Paket1` (pecahan dari `4115`) |
| 4120 | Pendapatan Dana BOS / Bantuan Pemerintah | Pendapatan Hibah | Kredit | `BB: 6244` (dipindah ke kelompok Pendapatan/Dana Terikat) |
| 4900 | Potongan / Beasiswa Siswa *(Kontra)* | Kontra Pendapatan | Debit | Untuk mencatat nilai bruto vs beasiswa secara transparan |
| **5000** | **HARGA POKOK PENJUALAN (HPP UNIT)** | **Header** | **Debit** | |
| 5110 | HPP Pengadaan Seragam Siswa | Beban Pokok | Debit | `P Seragam1` (`BB: 6233`) |
| 5120 | HPP Pengadaan Buku Paket | Beban Pokok | Debit | Baru (pasangan `Buku Paket1`) |
| **6000** | **BEBAN OPERASIONAL & PROGRAM** | **Header** | **Debit** | |
| 6110 | Beban Gaji & Nafkah Guru/Karyawan | Beban SDM | Debit | `Gaji1` 12 bln (`BB: 6221`) |
| 6115 | Beban THR Guru & Karyawan | Beban SDM | Debit | `Gaji1` bulan ke-13 |
| 6120 | Beban BPJS Kesehatan & Ketenagakerjaan | Beban SDM | Debit | `BPJS Tenaga Kerja1` (`BB: 6227`) |
| 6130 | Beban Pelatihan & Pengembangan Guru | Beban SDM | Debit | `Pelatihan1` (`BB: 6232`) |
| 6140 | Beban Seragam Guru | Beban SDM | Debit | `Seragam Guru` (`BB: 6236`) |
| 6210 | Beban Listrik | Beban Utilitas & Kantor | Debit | `Listrik1` (`BB: 6223`) |
| 6220 | Beban Telepon & Internet | Beban Utilitas & Kantor | Debit | `Telepon Internet1` (`BB: 6224`) |
| 6230 | Beban Alat Tulis Kantor (ATK) | Beban Utilitas & Kantor | Debit | `ATK1` (`BB: 6222`) |
| 6240 | Beban Konsumsi & Rumah Tangga | Beban Utilitas & Kantor | Debit | `Konsumsi1` (`BB: 6225`) |
| 6250 | Beban Kebersihan & Fogging | Beban Utilitas & Kantor | Debit | `Kebersihan1` (`BB: 6229`) |
| 6260 | Beban Transport & Rapat Dinas | Beban Utilitas & Kantor | Debit | `Transport Dinas1` (`6226`) & `Konsumsi Rapat1` (`6228`) |
| 6270 | Beban Pemeliharaan & Akomodasi | Beban Utilitas & Kantor | Debit | `Akomodasi & Perawatan` (`BB: 6242`) & item habis pakai `Sarana1` |
| 6310 | Beban Pengembangan Diri & Kesiswaan | Beban Akademik/Siswa | Debit | `Peng Diri1` (`BB: 6231`) |
| 6320 | Beban Barang Cetakan & Rapor | Beban Akademik/Siswa | Debit | `Cetakan1` (`BB: 6234`) |
| 6330 | Beban Ujian (UH, UTS, UAS, ANBK, TKA) | Beban Akademik/Siswa | Debit | `UAS1` (`BB: 6239`) |
| 6340 | Beban UKS & Kesehatan Siswa | Beban Akademik/Siswa | Debit | `P UKS1` (`BB: 6237`) |
| 6410 | Beban Promosi & PPDB | Beban Umum & Lainnya | Debit | `Promosi1` (`BB: 6240`) |
| 6420 | Beban Iuran Organisasi & BOS | Beban Umum & Lainnya | Debit | `Iuaran1` (`BB: 6230`) |
| 6430 | Beban Sumbangan Lingkungan | Beban Umum & Lainnya | Debit | `Lingkungan1` (`BB: 6238`) |
| 6440 | Beban Pajak (Reklame, PBB, Kendaraan) | Beban Umum & Lainnya | Debit | `Pajak` (`BB: 6241`) |
| 6450 | Beban Administrasi Bank | Beban Umum & Lainnya | Debit | `BB: 6245` |

---

## 7. Rekomendasi Entitas Inti Aplikasi Akunting

Agar aplikasi akunting dapat menampung siklus RKAS hingga Buku Besar secara utuh, struktur basis data minimal memerlukan entitas berikut:

1. **`units` (Unit Pendidikan):** SMP Islam Mumtaz, SMA Islam Mumtaz, dan Bersama/Yayasan (karena beberapa biaya seperti Listrik, Starlink, dan Gaji dipakai bersama, sedangkan SPP, BOS, dan Iuran MKKS terpisah per jenjang).
2. **`fiscal_years` (Tahun Anggaran):** Periode Juli 2026 sampai Juni 2027.
3. **`accounts` (Bagan Akun / COA):** Menggunakan tabel pada Bagian 6 dengan atribut `code`, `name`, `type`, `normal_balance`, dan `is_capex`.
4. **`budget_items` (Detail RKAS):** Menyimpan `fiscal_year_id`, `unit_id`, `account_id`, `description`, `volume`, `unit_measure`, `unit_price`, `frequency` (bulanan/semester/tahunan), `realization_rate` (misal 85% atau 100%), dan `total_amount`.
5. **`students` & `invoices` (Tagihan Siswa):** Mencatat status siswa (Reguler vs Beasiswa/Keringanan) untuk menghasilkan tagihan SPP, DPF, Pengembangan Pendidikan, Seragam, dan Buku Paket secara otomatis.
6. **`journal_entries` & `journal_lines` (Jurnal Umum & Buku Besar):** Setiap realisasi kas masuk/keluar (BSI/Tunai) wajib berpasangan (*double-entry*) dan terhubung ke `budget_items` untuk laporan **Anggaran vs Realisasi**.
