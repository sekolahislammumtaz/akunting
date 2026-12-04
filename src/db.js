import fs from 'node:fs';
import path from 'node:path';
import { DatabaseSync } from 'node:sqlite';
import { hashPassword } from './auth.js';

const DEFAULT_DB_PATH = path.resolve(process.cwd(), 'data', 'akunting.db');

export function initDatabase(dbPath = DEFAULT_DB_PATH) {
  if (dbPath !== ':memory:') {
    fs.mkdirSync(path.dirname(dbPath), { recursive: true });
  }
  const db = new DatabaseSync(dbPath);
  db.exec('PRAGMA foreign_keys = ON;');
  if (dbPath !== ':memory:') {
    db.exec('PRAGMA journal_mode = WAL; PRAGMA synchronous = NORMAL;');
  }

  db.exec(`
    CREATE TABLE IF NOT EXISTS users (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      username TEXT NOT NULL UNIQUE,
      password_hash TEXT NOT NULL,
      role TEXT NOT NULL CHECK(role IN ('akuntan', 'admin')),
      name TEXT NOT NULL,
      created_at TEXT NOT NULL DEFAULT (datetime('now'))
    );

    CREATE TABLE IF NOT EXISTS categories (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      type TEXT NOT NULL CHECK(type IN ('pendapatan', 'pengeluaran')),
      sheet_name TEXT NOT NULL UNIQUE,
      display_name TEXT NOT NULL,
      kode_akun TEXT NOT NULL,
      cluster TEXT NOT NULL,
      pagu_100 INTEGER NOT NULL DEFAULT 0,
      pagu_85 INTEGER NOT NULL DEFAULT 0,
      pos_utama TEXT NOT NULL DEFAULT '[]'
    );

    CREATE TABLE IF NOT EXISTS transactions (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      type TEXT NOT NULL CHECK(type IN ('pendapatan', 'pengeluaran')),
      category_id INTEGER NOT NULL,
      pos_item TEXT NOT NULL,
      unit_jenjang TEXT NOT NULL DEFAULT 'Bersama',
      tanggal TEXT NOT NULL,
      nominal INTEGER NOT NULL CHECK(nominal > 0),
      metode TEXT NOT NULL DEFAULT 'Transfer',
      keterangan TEXT DEFAULT '',
      bukti_path TEXT DEFAULT NULL,
      created_by INTEGER NOT NULL,
      created_at TEXT NOT NULL DEFAULT (datetime('now')),
      FOREIGN KEY (category_id) REFERENCES categories(id),
      FOREIGN KEY (created_by) REFERENCES users(id)
    );

    CREATE INDEX IF NOT EXISTS idx_transactions_tanggal ON transactions(tanggal);
    CREATE INDEX IF NOT EXISTS idx_transactions_type ON transactions(type);
    CREATE INDEX IF NOT EXISTS idx_transactions_category_id ON transactions(category_id);
  `);

  seedUsers(db);
  seedCategories(db);
  migrateExistingData(db);
  return db;
}

function seedUsers(db) {
  const count = db.prepare('SELECT COUNT(*) AS cnt FROM users').get().cnt;
  if (count > 0) return;

  const insert = db.prepare(
    'INSERT INTO users (username, password_hash, role, name) VALUES (?, ?, ?, ?)'
  );
  insert.run('akuntan', hashPassword('mumtaz123'), 'akuntan', 'Akuntan Sekolah');
  insert.run('admin', hashPassword('admin123'), 'admin', 'Admin Sekolah');
}

function seedCategories(db) {
  const count = db.prepare('SELECT COUNT(*) AS cnt FROM categories').get().cnt;
  if (count > 0) return;

  const pendapatanCategories = [
    {
      type: 'pendapatan',
      sheet_name: 'SPP',
      display_name: 'SPP (SMP & SMA)',
      kode_akun: '4111',
      cluster: 'Pendapatan Rutin Bulanan',
      pagu_100: 804600000,
      pagu_85: 683910000,
      pos_utama: ['SPP Kelas 7', 'SPP Kelas 8', 'SPP Kelas 9', 'SPP Kelas 10', 'SPP Kelas 11', 'SPP Kelas 12'],
    },
    {
      type: 'pendapatan',
      sheet_name: 'Pengembangan Pendidikan',
      display_name: 'Pengembangan Pendidikan',
      kode_akun: '4112',
      cluster: 'Pendapatan Semesteran',
      pagu_100: 314400000,
      pagu_85: 267240000,
      pos_utama: ['Peng. Pendidikan Kelas 7', 'Peng. Pendidikan Kelas 8', 'Peng. Pendidikan Kelas 9', 'Peng. Pendidikan Kelas 10', 'Peng. Pendidikan Kelas 11', 'Peng. Pendidikan Kelas 12'],
    },
    {
      type: 'pendapatan',
      sheet_name: 'Uang DPF',
      display_name: 'Dana Pengembangan Fasilitas (DPF)',
      kode_akun: '4113',
      cluster: 'Pendapatan Siswa Baru',
      pagu_100: 296700000,
      pagu_85: 252195000,
      pos_utama: ['DPF Siswa Baru SMP', 'DPF Siswa Baru SMA'],
    },
    {
      type: 'pendapatan',
      sheet_name: 'Seragam',
      display_name: 'Baju Seragam Siswa (6 Setel)',
      kode_akun: '4115',
      cluster: 'Pendapatan Unit / Perlengkapan',
      pagu_100: 84000000,
      pagu_85: 71400000,
      pos_utama: ['Seragam 6 Setel SMP', 'Seragam 6 Setel SMA'],
    },
    {
      type: 'pendapatan',
      sheet_name: 'Formulir',
      display_name: 'Formulir Pendaftaran',
      kode_akun: '4114',
      cluster: 'Pendapatan Siswa Baru',
      pagu_100: 15000000,
      pagu_85: 12750000,
      pos_utama: ['Biaya Formulir PPDB', 'Biaya Tes Masuk'],
    },
    {
      type: 'pendapatan',
      sheet_name: 'Buku Paket',
      display_name: 'Buku Paket',
      kode_akun: '4116',
      cluster: 'Pendapatan Unit / Perlengkapan',
      pagu_100: 0,
      pagu_85: 0,
      pos_utama: ['Buku Paket Kelas 7', 'Buku Paket Kelas 8', 'Buku Paket Kelas 9', 'Buku Paket Kelas 10', 'Buku Paket Kelas 11', 'Buku Paket Kelas 12'],
    },
  ];

  const pengeluaranCategories = [
    {
      type: 'pengeluaran',
      sheet_name: 'Gaji',
      display_name: 'Gaji Guru & Karyawan',
      kode_akun: '6110',
      cluster: 'SDM & Kesejahteraan',
      pagu_100: 542780576,
      pos_utama: ['Gaji Kepala & Wakil Sekolah', 'Gaji Guru', 'Gaji Admin & Staf', 'Gaji Janitor & Kebersihan', 'THR Bulan ke-13'],
    },
    {
      type: 'pengeluaran',
      sheet_name: 'Sarana',
      display_name: 'Sarana dan Prasarana',
      kode_akun: '1200',
      cluster: 'Sarana & Aset (Capex)',
      pagu_100: 249558000,
      pos_utama: ['Lapangan & Renovasi Floor/Atap', 'Sumur Bor & Kamar Mandi', 'AC, CCTV & Proyektor', 'Bangku, Meja & Loker', 'Peralatan Lab IPA & Printer', 'Perlengkapan Habis Pakai'],
    },
    {
      type: 'pengeluaran',
      sheet_name: 'Peng Diri',
      display_name: 'Pengembangan Diri & Kesiswaan',
      kode_akun: '6310',
      cluster: 'Kesiswaan & Akademik',
      pagu_100: 144418000,
      pos_utama: ['Materi Kajian Siswa & Ortu', 'Wisuda & MPLS', 'Sanlat Ganjil & Sanlat Puasa', 'Outbond, Field Trip & Renang', 'Ekskul (Memanah, Taekwondo, Futsal)', 'ANBK, TKA & Try Out'],
    },
    {
      type: 'pengeluaran',
      sheet_name: 'Listrik',
      display_name: 'Rekening Listrik',
      kode_akun: '6210',
      cluster: 'Operasional & Utilitas',
      pagu_100: 48000000,
      pos_utama: ['Tagihan Listrik Bulanan'],
    },
    {
      type: 'pengeluaran',
      sheet_name: 'Akomodasi & Perawatan',
      display_name: 'Akomodasi & Perawatan',
      kode_akun: '6270',
      cluster: 'Operasional & Utilitas',
      pagu_100: 37240000,
      pos_utama: ['Cat Ulang Kantor & Jasa Cat', 'Perawatan Sarana Lainnya', 'Servis AC & Isi Freon'],
    },
    {
      type: 'pengeluaran',
      sheet_name: 'BPJS Tenaga Kerja',
      display_name: 'BPJS Kesehatan & Ketenagakerjaan',
      kode_akun: '6120',
      cluster: 'SDM & Kesejahteraan',
      pagu_100: 36960000,
      pos_utama: ['BPJS Kesehatan (15 Orang)', 'BPJS Ketenagakerjaan (7 Orang)'],
    },
    {
      type: 'pengeluaran',
      sheet_name: 'Pelatihan',
      display_name: 'Pelatihan Guru',
      kode_akun: '6130',
      cluster: 'Kesiswaan & Akademik',
      pagu_100: 23000000,
      pos_utama: ['Pelatihan Pengembangan Diri Guru', 'In House Training Kurikulum', 'Transport Tahsin'],
    },
    {
      type: 'pengeluaran',
      sheet_name: 'Promosi',
      display_name: 'Promosi & PPDB',
      kode_akun: '6410',
      cluster: 'Promosi, Pajak & Umum',
      pagu_100: 21600000,
      pos_utama: ['Iklan Baliho', 'Iklan Media Sosial', 'Cetak Brosur, Spanduk & Stiker', 'Kunjungan Sekolah & Jaga Stand'],
    },
    {
      type: 'pengeluaran',
      sheet_name: 'Telepon Internet',
      display_name: 'Telepon & Internet',
      kode_akun: '6220',
      cluster: 'Operasional & Utilitas',
      pagu_100: 13340000,
      pos_utama: ['Internet Starlink', 'Telepon Indihome', 'Masa Aktif Nomor Sekolah'],
    },
    {
      type: 'pengeluaran',
      sheet_name: 'Kebersihan',
      display_name: 'Kebersihan & Fogging',
      kode_akun: '6250',
      cluster: 'Operasional & Utilitas',
      pagu_100: 10116000,
      pos_utama: ['Cairan & Bensin Fogging', 'Sabun Pel, Karbol & Hand Wash', 'Alat Kebersihan (Sapu, Pel, Tisu)'],
    },
    {
      type: 'pengeluaran',
      sheet_name: 'ATK',
      display_name: 'Alat Tulis Kantor (ATK)',
      kode_akun: '6230',
      cluster: 'Operasional & Utilitas',
      pagu_100: 9669000,
      pos_utama: ['Kertas HVS F4 & Jasmine', 'Fotokopi & Jilid', 'Tinta Printer, Toner & Spidol', 'Map, Bantex & Perlengkapan ATK'],
    },
    {
      type: 'pengeluaran',
      sheet_name: 'Transport Dinas',
      display_name: 'Transport Dinas',
      kode_akun: '6260',
      cluster: 'Operasional & Utilitas',
      pagu_100: 8900000,
      pos_utama: ['Transport Pengawas SMP & SMA', 'Transport Monev & Lomba', 'Transport Rapat MKKS, MGMP & Subrayon', 'Transport Operator & Laporan BOS'],
    },
    {
      type: 'pengeluaran',
      sheet_name: 'Cetakan',
      display_name: 'Barang Cetakan & Rapor',
      kode_akun: '6320',
      cluster: 'Kesiswaan & Akademik',
      pagu_100: 8555000,
      pos_utama: ['Rapor Portofolio & Kertas Rapor', 'Kartu Pelajar & Foto Kelulusan', 'Goodie Bag, Mug, Pena & Materai'],
    },
    {
      type: 'pengeluaran',
      sheet_name: 'Pajak',
      display_name: 'Pajak & Reklame',
      kode_akun: '6440',
      cluster: 'Promosi, Pajak & Umum',
      pagu_100: 8300000,
      pos_utama: ['Pajak Reklame', 'Pajak Kendaraan & PBB'],
    },
    {
      type: 'pengeluaran',
      sheet_name: 'Konsumsi',
      display_name: 'Konsumsi & Rumah Tangga',
      kode_akun: '6240',
      cluster: 'Operasional & Utilitas',
      pagu_100: 7400000,
      pos_utama: ['Air Minum Galon', 'Kopi, Gula & Teh', 'Air Mineral Gelas & Botol'],
    },
    {
      type: 'pengeluaran',
      sheet_name: 'Iuran',
      display_name: 'Iuran Organisasi & BOS',
      kode_akun: '6420',
      cluster: 'Operasional & Utilitas',
      pagu_100: 7148500,
      pos_utama: ['Iuran MKKS & FKKS', 'Iuran Subrayon & HUT PGRI/RI', 'Iuran BOS Swasta & Inspektorat', 'Iuran MGMP & Tali Kasih Internal'],
    },
    {
      type: 'pengeluaran',
      sheet_name: 'Konsumsi Rapat',
      display_name: 'Rapat Dinas Guru',
      kode_akun: '6261',
      cluster: 'Operasional & Utilitas',
      pagu_100: 3167000,
      pos_utama: ['Rapat Rakor & RAPBS', 'Rapat Akhir Semester Ganjil & Genap', 'Konsumsi Supervisi, Monev & Pengawas'],
    },
    {
      type: 'pengeluaran',
      sheet_name: 'UAS',
      display_name: 'UH, UTS, UAS',
      kode_akun: '6330',
      cluster: 'Kesiswaan & Akademik',
      pagu_100: 2694000,
      pos_utama: ['Aplikasi Ujian (Candy)', 'Pembelian Soal MKKS Ganjil & Genap', 'Pembelian Soal LUS/US SMP & SMA'],
    },
    {
      type: 'pengeluaran',
      sheet_name: 'Seragam Guru',
      display_name: 'Seragam Guru',
      kode_akun: '6140',
      cluster: 'Promosi, Pajak & Umum',
      pagu_100: 2460000,
      pos_utama: ['Seragam Baru Guru', 'Jas, Jubah, Kemeja & Koko'],
    },
    {
      type: 'pengeluaran',
      sheet_name: 'Lingkungan',
      display_name: 'Sumbangan Lingkungan',
      kode_akun: '6430',
      cluster: 'Operasional & Utilitas',
      pagu_100: 1020000,
      pos_utama: ['Racun Rumput & Bensin Potong Rumput', 'Sumbangan Lingkungan & Sampah'],
    },
    {
      type: 'pengeluaran',
      sheet_name: 'P UKS',
      display_name: 'Biaya UKS',
      kode_akun: '6340',
      cluster: 'Kesiswaan & Akademik',
      pagu_100: 500000,
      pos_utama: ['Obat-obatan (Paracetamol, Antasida, Minyak Kayu Putih)', 'Perlengkapan P3K (Plester, Kasa, Obat Merah)'],
    },
    {
      type: 'pengeluaran',
      sheet_name: 'P Seragam',
      display_name: 'Pengadaan Seragam Siswa',
      kode_akun: '5110',
      cluster: 'HPP Unit / Perlengkapan',
      pagu_100: 0,
      pos_utama: ['Seragam Siswa SMP (6 Setel + Badge)', 'Seragam Siswa SMA (6 Setel + Badge)'],
    },
  ];

  const insert = db.prepare(`
    INSERT INTO categories (type, sheet_name, display_name, kode_akun, cluster, pagu_100, pagu_85, pos_utama)
    VALUES (?, ?, ?, ?, ?, ?, ?, ?)
  `);

  for (const cat of [...pendapatanCategories, ...pengeluaranCategories]) {
    insert.run(
      cat.type,
      cat.sheet_name,
      cat.display_name,
      cat.kode_akun,
      cat.cluster,
      cat.pagu_100,
      cat.pagu_85 || cat.pagu_100,
      JSON.stringify(cat.pos_utama)
    );
  }
}

function migrateExistingData(db) {
  const renameMap = [
    ['SPP1', 'SPP'],
    ['Seragam1', 'Seragam'],
    ['Formulir 1', 'Formulir'],
    ['Uang DPF1', 'Uang DPF'],
    ['Pembinaa,Peng Diri1', 'Pengembangan Pendidikan'],
    ['Buku Paket1', 'Buku Paket'],
    ['Gaji1', 'Gaji'],
    ['ATK1', 'ATK'],
    ['Listrik1', 'Listrik'],
    ['Telepon Internet1', 'Telepon Internet'],
    ['Konsumsi1', 'Konsumsi'],
    ['Transport Dinas1', 'Transport Dinas'],
    ['BPJS Tenaga Kerja1', 'BPJS Tenaga Kerja'],
    ['Konsumsi Rapat1', 'Konsumsi Rapat'],
    ['Kebersihan1', 'Kebersihan'],
    ['Iuaran1', 'Iuran'],
    ['Peng Diri1', 'Peng Diri'],
    ['Pelatihan1', 'Pelatihan'],
    ['P Seragam1', 'P Seragam'],
    ['Cetakan1', 'Cetakan'],
    ['Sarana1', 'Sarana'],
    ['P UKS1', 'P UKS'],
    ['Lingkungan1', 'Lingkungan'],
    ['UAS1', 'UAS'],
    ['Promosi1', 'Promosi'],
  ];

  const updateCat = db.prepare('UPDATE categories SET sheet_name = ? WHERE sheet_name = ?');
  for (const [oldName, newName] of renameMap) {
    updateCat.run(newName, oldName);
  }

  db.exec(`
    UPDATE transactions SET metode = 'Transfer' WHERE metode IN ('Transfer BSI', 'Transfer BSI Mumtaz', 'Rekening BOP');
    UPDATE transactions SET metode = 'Tunai' WHERE metode IN ('Tunai Kas', 'Tunai Kas Mumtaz');
  `);
}
