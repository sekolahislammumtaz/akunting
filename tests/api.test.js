import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import test from 'node:test';
import PDFDocument from 'pdfkit';
import sharp from 'sharp';
import { createApp } from '../server.js';

function extractCookie(res) {
  const raw = res.headers.get('set-cookie');
  if (!raw) return '';
  return raw.split(';')[0];
}

test('Akunting Mumtaz: Kategori Bersih, RBAC Ketat, Konversi JPG 1080p, dan Laporan ISAK 35', async (t) => {
  const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'akunting-mz-test-'));
  const dbPath = path.join(tmpDir, 'test.db');
  const uploadDir = path.join(tmpDir, 'uploads');

  const { app, db } = createApp({ dbPath, uploadDir });
  const server = app.listen(0, '127.0.0.1');
  await new Promise((resolve) => server.once('listening', resolve));
  const { port } = server.address();
  const baseUrl = `http://127.0.0.1:${port}`;

  t.after(() => {
    server.close();
    db.close();
    fs.rmSync(tmpDir, { recursive: true, force: true });
  });

  // 1. Unauthenticated rejected
  assert.equal((await fetch(`${baseUrl}/api/me`)).status, 401);
  assert.equal((await fetch(`${baseUrl}/api/dashboard`)).status, 401);
  assert.equal((await fetch(`${baseUrl}/api/reports/accounting`)).status, 401);

  // 2. Login as Akuntan
  const loginAkuntan = await fetch(`${baseUrl}/api/login`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ username: 'akuntan', password: 'mumtaz123' }),
  });
  assert.equal(loginAkuntan.status, 200);
  const akuntanCookie = extractCookie(loginAkuntan);

  // 3. Verify clean category names (no '1' suffix, Pengembangan Pendidikan renamed)
  const catData = await (await fetch(`${baseUrl}/api/categories`, { headers: { Cookie: akuntanCookie } })).json();
  for (const c of catData.categories) {
    assert.ok(!c.sheet_name.endsWith('1'), `Category ${c.sheet_name} still ends with 1`);
  }
  const sppCat = catData.categories.find((c) => c.sheet_name === 'SPP');
  const ppCat = catData.categories.find((c) => c.sheet_name === 'Pengembangan Pendidikan');
  const atkCat = catData.categories.find((c) => c.sheet_name === 'ATK');
  const saranaCat = catData.categories.find((c) => c.sheet_name === 'Sarana');
  assert.ok(sppCat && ppCat && atkCat && saranaCat);

  // 4. Akuntan posts Pendapatan (Transfer)
  const postInc = await fetch(`${baseUrl}/api/transactions`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', Cookie: akuntanCookie },
    body: JSON.stringify({
      type: 'pendapatan',
      category_id: sppCat.id,
      pos_item: 'SPP Kelas 7',
      unit_jenjang: 'SMP',
      tanggal: '2026-11-05',
      nominal: '10.000.000',
      metode: 'Transfer',
      keterangan: 'SPP Kolektif',
    }),
  });
  assert.equal(postInc.status, 201);
  const incTx = (await postInc.json()).transaction;
  assert.equal(incTx.nominal, 10000000);
  assert.equal(incTx.metode, 'Transfer');

  // 5. Login as Admin Sekolah
  const loginAdmin = await fetch(`${baseUrl}/api/login`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ username: 'admin', password: 'admin123' }),
  });
  assert.equal(loginAdmin.status, 200);
  const adminCookie = extractCookie(loginAdmin);

  // 6. Admin CANNOT access dashboard or accounting reports
  assert.equal((await fetch(`${baseUrl}/api/dashboard`, { headers: { Cookie: adminCookie } })).status, 403);
  assert.equal((await fetch(`${baseUrl}/api/reports/accounting`, { headers: { Cookie: adminCookie } })).status, 403);
  assert.equal((await fetch(`${baseUrl}/api/reports/accounting-pdf`, { headers: { Cookie: adminCookie } })).status, 403);

  // Admin /api/categories only returns pengeluaran
  const adminCats = await (await fetch(`${baseUrl}/api/categories`, { headers: { Cookie: adminCookie } })).json();
  assert.ok(adminCats.categories.every((c) => c.type === 'pengeluaran'));

  // 7. Admin posts Pengeluaran (Tunai + PDF upload -> JPG 1080p) and Capex (Sarana)
  const pdfDoc = new PDFDocument({ size: 'A4' });
  const pdfChunks = [];
  pdfDoc.on('data', (c) => pdfChunks.push(c));
  pdfDoc.fontSize(20).text('Kwitansi Pembelian Sekolah Islam Mumtaz', 50, 50);
  pdfDoc.end();
  await new Promise((r) => pdfDoc.on('end', r));
  const pdfBuf = Buffer.concat(pdfChunks);

  const fdAtk = new FormData();
  fdAtk.append('type', 'pengeluaran');
  fdAtk.append('category_id', String(atkCat.id));
  fdAtk.append('pos_item', 'Kertas HVS F4 & Jasmine');
  fdAtk.append('tanggal', '2026-11-10');
  fdAtk.append('nominal', '1.500.000');
  fdAtk.append('metode', 'Tunai');
  fdAtk.append('bukti', new Blob([pdfBuf], { type: 'application/pdf' }), 'nota.pdf');

  const resAtk = await fetch(`${baseUrl}/api/transactions`, {
    method: 'POST',
    headers: { Cookie: adminCookie },
    body: fdAtk,
  });
  assert.equal(resAtk.status, 201);
  const atkTx = (await resAtk.json()).transaction;
  assert.equal(atkTx.metode, 'Tunai');
  assert.ok(atkTx.bukti_path.endsWith('.jpg'));
  const jpgMeta = await sharp(path.join(uploadDir, path.basename(atkTx.bukti_path))).metadata();
  assert.equal(jpgMeta.format, 'jpeg');
  assert.ok(jpgMeta.width <= 1920 && jpgMeta.height <= 1080);

  // Capex Sarana (Transfer)
  const fdCapex = new FormData();
  fdCapex.append('type', 'pengeluaran');
  fdCapex.append('category_id', String(saranaCat.id));
  fdCapex.append('pos_item', 'AC, CCTV & Proyektor');
  fdCapex.append('tanggal', '2026-11-12');
  fdCapex.append('nominal', '5.000.000');
  fdCapex.append('metode', 'Transfer');
  assert.equal((await fetch(`${baseUrl}/api/transactions`, { method: 'POST', headers: { Cookie: adminCookie }, body: fdCapex })).status, 201);

  // 8. Akuntan CAN view Pengeluaran inputted by Admin, but CANNOT input or delete Pengeluaran
  const akuntanViewExp = await fetch(`${baseUrl}/api/transactions?type=pengeluaran`, {
    headers: { Cookie: akuntanCookie },
  });
  assert.equal(akuntanViewExp.status, 200);
  const viewExpData = await akuntanViewExp.json();
  assert.equal(viewExpData.transactions.length, 2);

  const akuntanPostExp = await fetch(`${baseUrl}/api/transactions`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', Cookie: akuntanCookie },
    body: JSON.stringify({
      type: 'pengeluaran',
      category_id: atkCat.id,
      pos_item: 'Kertas HVS F4 & Jasmine',
      tanggal: '2026-11-11',
      nominal: '50.000',
    }),
  });
  assert.equal(akuntanPostExp.status, 403);

  const akuntanDelExp = await fetch(`${baseUrl}/api/transactions/${atkTx.id}`, {
    method: 'DELETE',
    headers: { Cookie: akuntanCookie },
  });
  assert.equal(akuntanDelExp.status, 403);

  // 9. Akuntan retrieves complete ISAK 35 Accounting Report & PDF
  const repRes = await fetch(`${baseUrl}/api/reports/accounting?start_date=2026-11-01&end_date=2026-11-30`, {
    headers: { Cookie: akuntanCookie },
  });
  assert.equal(repRes.status, 200);
  const { report } = await repRes.json();

  assert.equal(report.neraca_saldo.seimbang, true);
  assert.equal(report.neraca_saldo.total_debit, report.neraca_saldo.total_kredit);
  assert.equal(report.laporan_aktivitas.total_pendapatan, 10000000);
  assert.equal(report.laporan_aktivitas.total_beban, 1500000);
  assert.equal(report.laporan_aktivitas.surplus_defisit, 8500000);
  assert.equal(report.posisi_keuangan.total_aset, 8500000); // Bank 5jt - Kas 1.5jt + Aset Tetap 5jt = 8.5jt
  assert.equal(report.posisi_keuangan.total_liabilitas_aset_neto, 8500000);

  const repPdfRes = await fetch(`${baseUrl}/api/reports/accounting-pdf?start_date=2026-11-01&end_date=2026-11-30`, {
    headers: { Cookie: akuntanCookie },
  });
  assert.equal(repPdfRes.status, 200);
  assert.equal(repPdfRes.headers.get('content-type'), 'application/pdf');
});
