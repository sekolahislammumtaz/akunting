import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { pathToFileURL } from 'node:url';
import express from 'express';
import multer from 'multer';
import { buildAccountingReport } from './src/accounting.js';
import {
  clearSessionCookie,
  createSessionToken,
  requireAuth,
  requireRole,
  setSessionCookie,
  verifyPassword,
} from './src/auth.js';
import { initDatabase } from './src/db.js';

const ALLOWED_UPLOAD_MIME = new Set([
  'image/jpeg',
  'image/png',
  'image/webp',
  'application/pdf',
]);

let sharpPromise;
async function getSharp() {
  if (!sharpPromise) {
    sharpPromise = import('sharp').then(({ default: sharp }) => {
      sharp.cache(false);
      sharp.concurrency(1);
      return sharp;
    });
  }
  return sharpPromise;
}

async function getPdfDocument() {
  const { default: PDFDocument } = await import('pdfkit');
  return PDFDocument;
}

async function convertBufferToJpg1080p(buffer, mimetype) {
  let imageBuffer = buffer;
  const isPdf = mimetype === 'application/pdf';
  if (isPdf) {
    const mupdf = await import('mupdf');
    let doc;
    let page;
    let pixmap;
    try {
      doc = mupdf.Document.openDocument(buffer, 'application/pdf');
      if (doc.countPages() === 0) {
        throw new Error('Berkas PDF kosong dan tidak memiliki halaman.');
      }
      page = doc.loadPage(0);
      pixmap = page.toPixmap(
        mupdf.Matrix.scale(2, 2),
        mupdf.ColorSpace.DeviceRGB,
        false,
        true
      );
      imageBuffer = Buffer.from(pixmap.asPNG());
    } finally {
      pixmap?.destroy?.();
      page?.destroy?.();
      doc?.destroy?.();
    }
  }

  const sharp = await getSharp();
  return sharp(imageBuffer)
    .rotate()
    .resize({
      width: 1920,
      height: 1080,
      fit: 'inside',
      withoutEnlargement: true,
    })
    .jpeg({ quality: 80 })
    .toBuffer();
}

function formatRupiah(num) {
  return new Intl.NumberFormat('id-ID', {
    style: 'currency',
    currency: 'IDR',
    maximumFractionDigits: 0,
  }).format(Number(num || 0));
}

function formatDateId(isoDate) {
  if (!isoDate || !isoDate.includes('-')) return isoDate || '-';
  const [y, m, d] = isoDate.split('-');
  return `${d}-${m}-${y}`;
}

export function createApp({
  dbPath = path.resolve(process.cwd(), 'data', 'akunting.db'),
  uploadDir = path.resolve(process.cwd(), 'uploads'),
} = {}) {
  fs.mkdirSync(uploadDir, { recursive: true });
  const db = initDatabase(dbPath);
  const app = express();

  app.use(express.json());
  app.use(express.urlencoded({ extended: false }));

  const upload = multer({
    storage: multer.memoryStorage(),
    limits: { fileSize: 15 * 1024 * 1024 },
    fileFilter: (_req, file, cb) => {
      if (!ALLOWED_UPLOAD_MIME.has(file.mimetype)) {
        return cb(new Error('Format berkas harus JPG, PNG, WEBP, atau PDF.'));
      }
      cb(null, true);
    },
  });

  app.use(express.static(path.resolve(process.cwd(), 'public')));

  app.get('/uploads/:filename', requireAuth, (req, res) => {
    const safeName = path.basename(req.params.filename);
    const fullPath = path.join(uploadDir, safeName);
    if (!fs.existsSync(fullPath)) {
      return res.status(404).json({ error: 'Berkas bukti tidak ditemukan.' });
    }
    res.sendFile(safeName, { root: uploadDir });
  });

  // --- AUTH ENDPOINTS ---
  app.post('/api/login', (req, res) => {
    const { username, password } = req.body || {};
    if (!username || !password) {
      return res.status(400).json({ error: 'Username dan kata sandi wajib diisi.' });
    }

    const user = db
      .prepare('SELECT id, username, password_hash, role, name FROM users WHERE username = ?')
      .get(String(username).trim());

    if (!user || !verifyPassword(String(password), user.password_hash)) {
      return res.status(401).json({
        error: 'Username atau kata sandi salah. Periksa kembali lalu coba lagi.',
      });
    }

    const token = createSessionToken(user);
    setSessionCookie(res, token);
    res.json({
      user: {
        id: user.id,
        username: user.username,
        role: user.role,
        name: user.name,
      },
    });
  });

  app.post('/api/logout', (_req, res) => {
    clearSessionCookie(res);
    res.json({ ok: true });
  });

  app.get('/api/me', requireAuth, (req, res) => {
    res.json({
      user: {
        id: req.user.id,
        username: req.user.username,
        role: req.user.role,
        name: req.user.name,
      },
    });
  });

  // --- CATEGORIES (Admin hanya mendapat kategori pengeluaran; Akuntan mendapat semua) ---
  app.get('/api/categories', requireAuth, (req, res) => {
    let effectiveType = req.query.type;
    if (req.user.role === 'admin') {
      effectiveType = 'pengeluaran';
    }
    const where =
      effectiveType === 'pendapatan' || effectiveType === 'pengeluaran'
        ? 'WHERE c.type = ?'
        : '';
    const params = where ? [effectiveType] : [];

    const rows = db
      .prepare(
        `
        SELECT
          c.id,
          c.type,
          c.sheet_name,
          c.display_name,
          c.kode_akun,
          c.cluster,
          c.pagu_100,
          c.pagu_85,
          c.pos_utama,
          COALESCE(SUM(t.nominal), 0) AS realisasi,
          COUNT(t.id) AS jumlah_transaksi
        FROM categories c
        LEFT JOIN transactions t ON t.category_id = c.id
        ${where}
        GROUP BY c.id
        ORDER BY c.type ASC, c.pagu_100 DESC, c.id ASC
      `
      )
      .all(...params);

    const parsed = rows.map((r) => ({
      ...r,
      pos_utama: JSON.parse(r.pos_utama || '[]'),
    }));
    res.json({ categories: parsed });
  });

  // --- DASHBOARD RINGKASAN RKAS (KHUSUS AKUNTAN) ---
  app.get('/api/dashboard', requireAuth, requireRole('akuntan'), (_req, res) => {
    const catTotals = db
      .prepare(
        `
        SELECT
          type,
          COALESCE(SUM(pagu_100), 0) AS total_pagu_100,
          COALESCE(SUM(pagu_85), 0) AS total_pagu_85
        FROM categories
        GROUP BY type
      `
      )
      .all();

    const txTotals = db
      .prepare(
        `
        SELECT
          type,
          COALESCE(SUM(nominal), 0) AS total_realisasi,
          COUNT(*) AS total_transaksi
        FROM transactions
        GROUP BY type
      `
      )
      .all();

    const byType = (rows, type, key) => rows.find((r) => r.type === type)?.[key] || 0;

    const paguPendapatan100 = byType(catTotals, 'pendapatan', 'total_pagu_100');
    const paguPendapatan85 = byType(catTotals, 'pendapatan', 'total_pagu_85');
    const realisasiPendapatan = byType(txTotals, 'pendapatan', 'total_realisasi');
    const countPendapatan = byType(txTotals, 'pendapatan', 'total_transaksi');

    const paguPengeluaran = byType(catTotals, 'pengeluaran', 'total_pagu_100');
    const realisasiPengeluaran = byType(txTotals, 'pengeluaran', 'total_realisasi');
    const countPengeluaran = byType(txTotals, 'pengeluaran', 'total_transaksi');

    res.json({
      summary: {
        pagu_pendapatan_100: paguPendapatan100,
        pagu_pendapatan_85: paguPendapatan85,
        realisasi_pendapatan: realisasiPendapatan,
        count_pendapatan: countPendapatan,
        pagu_pengeluaran: paguPengeluaran,
        realisasi_pengeluaran: realisasiPengeluaran,
        count_pengeluaran: countPengeluaran,
        saldo_kas: realisasiPendapatan - realisasiPengeluaran,
        proyeksi_surplus_100: paguPendapatan100 - paguPengeluaran,
        proyeksi_surplus_85: paguPendapatan85 - paguPengeluaran,
      },
    });
  });

  // --- LAPORAN AKUNTANSI LENGKAP (KHUSUS AKUNTAN, STANDAR ISAK 35) ---
  app.get('/api/reports/accounting', requireAuth, requireRole('akuntan'), (req, res) => {
    const { start_date, end_date } = req.query;
    if (start_date && end_date && start_date > end_date) {
      return res.status(400).json({ error: 'Tanggal awal tidak boleh melebihi tanggal akhir.' });
    }
    const report = buildAccountingReport(db, {
      startDate: start_date ? String(start_date) : null,
      endDate: end_date ? String(end_date) : null,
    });
    res.json({ report });
  });

  app.get('/api/reports/accounting-pdf', requireAuth, requireRole('akuntan'), async (req, res) => {
    const { start_date, end_date } = req.query;
    if (start_date && end_date && start_date > end_date) {
      return res.status(400).json({ error: 'Tanggal awal tidak boleh melebihi tanggal akhir.' });
    }
    const report = buildAccountingReport(db, {
      startDate: start_date ? String(start_date) : null,
      endDate: end_date ? String(end_date) : null,
      includeDetails: false,
    });

    const PDFDocument = await getPdfDocument();
    const doc = new PDFDocument({ size: 'A4', margin: 40 });
    res.setHeader('Content-Type', 'application/pdf');
    res.setHeader(
      'Content-Disposition',
      `attachment; filename="laporan-akuntansi-mumtaz-${start_date || 'awal'}-sd-${end_date || 'akhir'}.pdf"`
    );
    doc.pipe(res);

    const periodeText =
      start_date && end_date
        ? `Periode: ${formatDateId(String(start_date))} s.d. ${formatDateId(String(end_date))}`
        : 'Periode: Seluruh Transaksi Tercatat';

    const drawHeader = (title) => {
      doc.fillColor('#0d1538').font('Helvetica-Bold').fontSize(14).text('Akunting Mumtaz - Sekolah Islam Mumtaz');
      doc.fillColor('#475569').font('Helvetica').fontSize(10).text(`${title} | ${periodeText}`);
      doc.moveDown(0.5);
      doc.moveTo(40, doc.y).lineTo(555, doc.y).strokeColor('#eab308').lineWidth(1.5).stroke();
      doc.moveDown(0.8);
    };

    const drawRow = (label, value, bold = false, indent = 0) => {
      const y = doc.y;
      doc
        .fillColor('#0f172a')
        .font(bold ? 'Helvetica-Bold' : 'Helvetica')
        .fontSize(9.5)
        .text(label, 40 + indent, y, { width: 350 });
      doc
        .font(bold ? 'Helvetica-Bold' : 'Helvetica')
        .text(value, 390, y, { width: 165, align: 'right' });
      doc.moveDown(0.35);
    };

    // 1. Laporan Aktivitas (ISAK 35)
    drawHeader('Laporan Aktivitas (ISAK 35)');
    doc.fillColor('#0d1538').font('Helvetica-Bold').fontSize(10.5).text('PENDAPATAN');
    doc.moveDown(0.3);
    if (report.laporan_aktivitas.pendapatan.length === 0) {
      drawRow('Belum ada pendapatan tercatat', formatRupiah(0), false, 12);
    } else {
      for (const item of report.laporan_aktivitas.pendapatan) {
        drawRow(`${item.kode_akun} - ${item.nama_akun}`, formatRupiah(item.jumlah), false, 12);
      }
    }
    drawRow('Total Pendapatan', formatRupiah(report.laporan_aktivitas.total_pendapatan), true);
    doc.moveDown(0.6);

    doc.fillColor('#0d1538').font('Helvetica-Bold').fontSize(10.5).text('BEBAN OPERASIONAL & PROGRAM');
    doc.moveDown(0.3);
    if (report.laporan_aktivitas.beban.length === 0) {
      drawRow('Belum ada beban tercatat', formatRupiah(0), false, 12);
    } else {
      for (const item of report.laporan_aktivitas.beban) {
        drawRow(`${item.kode_akun} - ${item.nama_akun}`, formatRupiah(item.jumlah), false, 12);
      }
    }
    drawRow('Total Beban', formatRupiah(report.laporan_aktivitas.total_beban), true);
    doc.moveDown(0.6);
    drawRow('SURPLUS / (DEFISIT) PERIODE BERJALAN', formatRupiah(report.laporan_aktivitas.surplus_defisit), true);

    // 2. Laporan Posisi Keuangan (Neraca) & Arus Kas
    doc.moveDown(1.2);
    doc.fillColor('#0d1538').font('Helvetica-Bold').fontSize(11).text('LAPORAN POSISI KEUANGAN (NERACA - ISAK 35)');
    doc.moveDown(0.4);
    for (const a of report.posisi_keuangan.aset_lancar) {
      drawRow(`${a.kode_akun} - ${a.nama_akun}`, formatRupiah(a.jumlah), false, 12);
    }
    for (const a of report.posisi_keuangan.aset_tetap) {
      drawRow(`${a.kode_akun} - ${a.nama_akun}`, formatRupiah(a.jumlah), false, 12);
    }
    drawRow('Total Aset', formatRupiah(report.posisi_keuangan.total_aset), true);
    drawRow('Liabilitas', formatRupiah(report.posisi_keuangan.liabilitas), false, 12);
    drawRow('Aset Neto Tanpa Pembatasan', formatRupiah(report.posisi_keuangan.aset_neto_tanpa_pembatasan), false, 12);
    drawRow('Total Liabilitas & Aset Neto', formatRupiah(report.posisi_keuangan.total_liabilitas_aset_neto), true);

    doc.moveDown(1);
    doc.fillColor('#0d1538').font('Helvetica-Bold').fontSize(11).text('LAPORAN ARUS KAS');
    doc.moveDown(0.4);
    drawRow('Penerimaan Kas Operasi (Pendapatan)', formatRupiah(report.arus_kas.operasi_masuk), false, 12);
    drawRow('Pengeluaran Kas Operasi (Beban)', formatRupiah(-report.arus_kas.operasi_keluar), false, 12);
    drawRow('Arus Kas Bersih Aktivitas Operasi', formatRupiah(report.arus_kas.operasi_bersih), true);
    drawRow('Arus Kas Aktivitas Investasi (Sarana/Capex)', formatRupiah(report.arus_kas.investasi_bersih), false, 12);
    drawRow('Kenaikan / (Penurunan) Kas Bersih', formatRupiah(report.arus_kas.kenaikan_kas_bersih), true);

    // 3. Neraca Saldo pada halaman baru
    doc.addPage();
    drawHeader('Neraca Saldo (Trial Balance)');
    for (const row of report.neraca_saldo.rows) {
      const y = doc.y;
      doc.fillColor('#0f172a').font('Helvetica').fontSize(9).text(`${row.kode_akun} · ${row.nama_akun}`, 40, y, { width: 260 });
      doc.text(row.debit ? formatRupiah(row.debit) : '-', 300, y, { width: 125, align: 'right' });
      doc.text(row.kredit ? formatRupiah(row.kredit) : '-', 430, y, { width: 125, align: 'right' });
      doc.moveDown(0.35);
    }
    doc.moveDown(0.4);
    const ty = doc.y;
    doc.fillColor('#0d1538').font('Helvetica-Bold').fontSize(9.5).text('TOTAL NERACA SALDO', 40, ty, { width: 260 });
    doc.text(formatRupiah(report.neraca_saldo.total_debit), 300, ty, { width: 125, align: 'right' });
    doc.text(formatRupiah(report.neraca_saldo.total_kredit), 430, ty, { width: 125, align: 'right' });

    doc.end();
  });

  // --- EXPORT BUKTI PEMBELIAN TO PDF (ADMIN ONLY, 4 BUKTI PER HALAMAN A4 / F4) ---
  app.get('/api/transactions/export-pdf', requireAuth, requireRole('admin'), async (req, res) => {
    const { start_date, end_date, paper = 'A4' } = req.query;
    if (!start_date || !end_date) {
      return res.status(400).json({ error: 'Pilih tanggal awal dan tanggal akhir terlebih dahulu.' });
    }
    if (start_date > end_date) {
      return res.status(400).json({ error: 'Tanggal awal tidak boleh melebihi tanggal akhir.' });
    }

    const rows = db
      .prepare(
        `
        SELECT
          t.*,
          c.sheet_name,
          c.display_name AS category_name,
          c.kode_akun
        FROM transactions t
        JOIN categories c ON c.id = t.category_id
        WHERE t.type = 'pengeluaran'
          AND t.bukti_path IS NOT NULL
          AND t.tanggal >= ?
          AND t.tanggal <= ?
        ORDER BY t.tanggal ASC, t.id ASC
      `
      )
      .all(String(start_date), String(end_date));

    if (rows.length === 0) {
      return res.status(404).json({
        error: 'Tidak ada bukti pembelian pada rentang tanggal tersebut.',
      });
    }

    const paperUpper = String(paper).toUpperCase() === 'F4' ? 'F4' : 'A4';
    const pageSize = paperUpper === 'F4' ? [609.45, 935.43] : [595.28, 841.89];

    const PDFDocument = await getPdfDocument();
    const doc = new PDFDocument({
      size: pageSize,
      margin: 28,
      autoFirstPage: false,
    });

    res.setHeader('Content-Type', 'application/pdf');
    res.setHeader(
      'Content-Disposition',
      `attachment; filename="bukti-pembelian-${start_date}-sd-${end_date}-${paperUpper}.pdf"`
    );
    doc.pipe(res);

    const margin = 28;
    const gap = 14;
    const headerHeight = 46;
    const pageWidth = pageSize[0];
    const pageHeight = pageSize[1];
    const usableW = pageWidth - margin * 2;
    const usableH = pageHeight - margin * 2 - headerHeight;
    const cellW = (usableW - gap) / 2;
    const cellH = (usableH - gap) / 2;

    for (let i = 0; i < rows.length; i += 4) {
      doc.addPage({ size: pageSize, margin });
      const pageNum = Math.floor(i / 4) + 1;
      const totalPages = Math.ceil(rows.length / 4);

      doc
        .fillColor('#0d1538')
        .font('Helvetica-Bold')
        .fontSize(12)
        .text('Bukti Pembelian & Transfer - Sekolah Islam Mumtaz', margin, margin);
      doc
        .fillColor('#475569')
        .font('Helvetica')
        .fontSize(9)
        .text(
          `Periode: ${formatDateId(String(start_date))} s.d. ${formatDateId(String(end_date))}  |  Kertas: ${paperUpper}  |  Halaman ${pageNum} dari ${totalPages}`,
          margin,
          margin + 17
        );
      doc
        .moveTo(margin, margin + 34)
        .lineTo(pageWidth - margin, margin + 34)
        .strokeColor('#eab308')
        .lineWidth(1.5)
        .stroke();

      const slice = rows.slice(i, i + 4);
      slice.forEach((tx, idx) => {
        const col = idx % 2;
        const row = Math.floor(idx / 2);
        const x = margin + col * (cellW + gap);
        const y = margin + headerHeight + row * (cellH + gap);

        doc
          .roundedRect(x, y, cellW, cellH, 6)
          .strokeColor('#cbd5e1')
          .lineWidth(1)
          .stroke();

        const pad = 10;
        doc
          .fillColor('#0d1538')
          .font('Helvetica-Bold')
          .fontSize(9)
          .text(`${formatDateId(tx.tanggal)} · ${tx.sheet_name}`, x + pad, y + pad, {
            width: cellW - pad * 2,
            ellipsis: true,
          });
        doc
          .fillColor('#1e293b')
          .font('Helvetica')
          .fontSize(8.5)
          .text(tx.pos_item, x + pad, y + pad + 12, {
            width: cellW - pad * 2,
            ellipsis: true,
          });
        doc
          .fillColor('#b91c1c')
          .font('Helvetica-Bold')
          .fontSize(9.5)
          .text(formatRupiah(tx.nominal), x + pad, y + pad + 24, {
            width: cellW - pad * 2,
          });
        doc
          .fillColor('#64748b')
          .font('Helvetica')
          .fontSize(7.5)
          .text(tx.keterangan || '-', x + pad, y + pad + 37, {
            width: cellW - pad * 2,
            ellipsis: true,
          });

        const imgTop = y + pad + 52;
        const imgBoxW = cellW - pad * 2;
        const imgBoxH = cellH - (pad * 2 + 52);
        const imgPath = path.join(uploadDir, path.basename(tx.bukti_path));

        if (fs.existsSync(imgPath)) {
          try {
            doc.image(imgPath, x + pad, imgTop, {
              fit: [imgBoxW, imgBoxH],
              align: 'center',
              valign: 'center',
            });
          } catch {
            doc
              .fillColor('#94a3b8')
              .fontSize(8)
              .text('Gambar tidak dapat dimuat', x + pad, imgTop + 20);
          }
        }
      });
    }

    doc.end();
  });

  // --- TRANSACTIONS ---
  app.get('/api/transactions', requireAuth, (req, res) => {
    const { type, category_id, search, start_date, end_date } = req.query;
    const clauses = [];
    const params = [];

    // Admin hanya bisa melihat transaksi pengeluaran
    let effectiveType = type;
    if (req.user.role === 'admin') {
      effectiveType = 'pengeluaran';
    }

    if (effectiveType === 'pendapatan' || effectiveType === 'pengeluaran') {
      clauses.push('t.type = ?');
      params.push(effectiveType);
    }
    if (category_id) {
      clauses.push('t.category_id = ?');
      params.push(Number(category_id));
    }
    if (start_date) {
      clauses.push('t.tanggal >= ?');
      params.push(String(start_date));
    }
    if (end_date) {
      clauses.push('t.tanggal <= ?');
      params.push(String(end_date));
    }
    if (search && String(search).trim()) {
      clauses.push('(t.pos_item LIKE ? OR t.keterangan LIKE ? OR c.sheet_name LIKE ?)');
      const term = `%${String(search).trim()}%`;
      params.push(term, term, term);
    }

    const where = clauses.length > 0 ? `WHERE ${clauses.join(' AND ')}` : '';
    const rows = db
      .prepare(
        `
        SELECT
          t.*,
          c.sheet_name,
          c.display_name AS category_name,
          c.kode_akun,
          u.name AS inputer_name,
          u.role AS inputer_role
        FROM transactions t
        JOIN categories c ON c.id = t.category_id
        JOIN users u ON u.id = t.created_by
        ${where}
        ORDER BY t.tanggal DESC, t.id DESC
      `
      )
      .all(...params);

    res.json({ transactions: rows });
  });

  app.post('/api/transactions', requireAuth, requireRole('akuntan', 'admin'), (req, res) => {
    upload.single('bukti')(req, res, async (err) => {
      try {
        if (err) {
          return res.status(400).json({ error: err.message || 'Gagal mengunggah berkas.' });
        }

        const { type, category_id, pos_item, unit_jenjang, tanggal, nominal, metode, keterangan } =
          req.body || {};

        if (type !== 'pendapatan' && type !== 'pengeluaran') {
          return res.status(400).json({ error: 'Jenis transaksi tidak valid.' });
        }

        if (type === 'pendapatan' && req.user.role !== 'akuntan') {
          return res.status(403).json({
            error: 'Akses ditolak. Hanya Akuntan yang dapat mencatat Pendapatan.',
          });
        }
        if (type === 'pengeluaran' && req.user.role !== 'admin') {
          return res.status(403).json({
            error: 'Akses ditolak. Hanya Admin Sekolah yang dapat mencatat Pengeluaran.',
          });
        }

        const catId = Number(category_id);
        const cleanNominal = String(nominal ?? '').replace(/\./g, '');
        const amount = Number(cleanNominal);
        if (!catId || !pos_item || !tanggal || !Number.isFinite(amount) || amount <= 0) {
          return res.status(400).json({
            error: 'Lengkapi kategori, pos utama, tanggal, dan nominal lebih dari 0.',
          });
        }

        const validMetode = metode === 'Tunai' ? 'Tunai' : 'Transfer';

        const category = db
          .prepare('SELECT id, type FROM categories WHERE id = ?')
          .get(catId);

        if (!category || category.type !== type) {
          return res.status(400).json({ error: 'Kategori tidak sesuai dengan jenis transaksi.' });
        }

        let buktiPath = null;
        if (type === 'pengeluaran' && req.file) {
          try {
            const jpgBuffer = await convertBufferToJpg1080p(req.file.buffer, req.file.mimetype);
            const filename = `bukti-${Date.now()}-${crypto.randomBytes(6).toString('hex')}.jpg`;
            fs.writeFileSync(path.join(uploadDir, filename), jpgBuffer);
            buktiPath = `/uploads/${filename}`;
          } catch (convErr) {
            return res.status(400).json({
              error: `Gagal memproses berkas bukti: ${convErr.message}`,
            });
          } finally {
            req.file.buffer = null;
          }
        }

        const result = db
          .prepare(
            `
            INSERT INTO transactions (
              type, category_id, pos_item, unit_jenjang, tanggal, nominal, metode, keterangan, bukti_path, created_by
            ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
          `
          )
          .run(
            type,
            catId,
            String(pos_item).trim(),
            String(unit_jenjang || 'Bersama').trim(),
            String(tanggal).trim(),
            Math.round(amount),
            validMetode,
            String(keterangan || '').trim(),
            buktiPath,
            req.user.id
          );

        const created = db
          .prepare(
            `
            SELECT
              t.*,
              c.sheet_name,
              c.display_name AS category_name,
              c.kode_akun,
              u.name AS inputer_name,
              u.role AS inputer_role
            FROM transactions t
            JOIN categories c ON c.id = t.category_id
            JOIN users u ON u.id = t.created_by
            WHERE t.id = ?
          `
          )
          .get(result.lastInsertRowid);

        res.status(201).json({ transaction: created });
      } finally {
        if (req.file) {
          req.file.buffer = null;
        }
      }
    });
  });

  app.delete('/api/transactions/:id', requireAuth, (req, res) => {
    const txId = Number(req.params.id);
    const tx = db.prepare('SELECT * FROM transactions WHERE id = ?').get(txId);
    if (!tx) {
      return res.status(404).json({ error: 'Transaksi tidak ditemukan.' });
    }

    if (tx.type === 'pendapatan' && req.user.role !== 'akuntan') {
      return res.status(403).json({ error: 'Hanya Akuntan yang dapat menghapus Pendapatan.' });
    }
    if (tx.type === 'pengeluaran' && req.user.role !== 'admin') {
      return res.status(403).json({ error: 'Hanya Admin Sekolah yang dapat menghapus Pengeluaran.' });
    }

    db.prepare('DELETE FROM transactions WHERE id = ?').run(txId);

    if (tx.bukti_path) {
      const filePath = path.join(uploadDir, path.basename(tx.bukti_path));
      if (fs.existsSync(filePath)) {
        fs.unlinkSync(filePath);
      }
    }

    res.json({ ok: true });
  });

  app.patch('/api/transactions/:id/bukti', requireAuth, requireRole('admin'), (req, res) => {
    upload.single('bukti')(req, res, async (err) => {
      try {
        if (err) {
          return res.status(400).json({ error: err.message || 'Gagal mengunggah berkas.' });
        }

        const txId = Number(req.params.id);
        const tx = db.prepare('SELECT * FROM transactions WHERE id = ?').get(txId);
        if (!tx) {
          return res.status(404).json({ error: 'Transaksi tidak ditemukan.' });
        }

        if (tx.type !== 'pengeluaran') {
          return res.status(400).json({ error: 'Hanya transaksi pengeluaran yang dapat mengunggah bukti.' });
        }

        if (!req.file) {
          return res.status(400).json({ error: 'Berkas bukti tidak ditemukan.' });
        }

        let buktiPath = null;
        try {
          const jpgBuffer = await convertBufferToJpg1080p(req.file.buffer, req.file.mimetype);
          const filename = `bukti-${Date.now()}-${crypto.randomBytes(6).toString('hex')}.jpg`;
          fs.writeFileSync(path.join(uploadDir, filename), jpgBuffer);
          buktiPath = `/uploads/${filename}`;
        } catch (convErr) {
          return res.status(400).json({
            error: `Gagal memproses berkas bukti: ${convErr.message}`,
          });
        } finally {
          req.file.buffer = null;
        }

        if (tx.bukti_path) {
          const oldFile = path.join(uploadDir, path.basename(tx.bukti_path));
          if (fs.existsSync(oldFile)) {
            fs.unlinkSync(oldFile);
          }
        }

        db.prepare('UPDATE transactions SET bukti_path = ? WHERE id = ?').run(buktiPath, txId);

        const updated = db
          .prepare(
            `
            SELECT
              t.*,
              c.sheet_name,
              c.display_name AS category_name,
              c.kode_akun,
              u.name AS inputer_name,
              u.role AS inputer_role
            FROM transactions t
            JOIN categories c ON c.id = t.category_id
            JOIN users u ON u.id = t.created_by
            WHERE t.id = ?
          `
          )
          .get(txId);

        res.json({ transaction: updated });
      } finally {
        if (req.file) {
          req.file.buffer = null;
        }
      }
    });
  });

  return { app, db };
}

// PM2 menjalankan script lewat ProcessContainerFork.js, jadi argv[1] bukan file ini.
const isMain =
  Boolean(process.env.pm_id) ||
  (process.argv[1] && import.meta.url === pathToFileURL(path.resolve(process.argv[1])).href);

if (isMain) {
  const PORT = Number(process.env.PORT || 3100);
  const HOST = process.env.HOST || '0.0.0.0';
  const { app } = createApp();
  app.listen(PORT, HOST, () => {
    console.log(`Server Akunting Mumtaz berjalan di http://${HOST}:${PORT}`);
  });
}
