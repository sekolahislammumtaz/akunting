export function buildAccountingReport(db, { startDate, endDate, includeDetails = true } = {}) {
  const clauses = [];
  const params = [];
  if (startDate) {
    clauses.push('t.tanggal >= ?');
    params.push(startDate);
  }
  if (endDate) {
    clauses.push('t.tanggal <= ?');
    params.push(endDate);
  }
  const where = clauses.length > 0 ? `WHERE ${clauses.join(' AND ')}` : '';

  const transactions = db
    .prepare(
      `
      SELECT
        t.*,
        c.sheet_name,
        c.display_name AS category_name,
        c.kode_akun,
        c.cluster
      FROM transactions t
      JOIN categories c ON c.id = t.category_id
      ${where}
      ORDER BY t.tanggal ASC, t.id ASC
    `
    )
    .all(...params);

  const journal = [];
  const ledgerMap = new Map();

  const ensureAccount = (kode, nama, tipe, normalBalance) => {
    if (!ledgerMap.has(kode)) {
      ledgerMap.set(kode, {
        kode_akun: kode,
        nama_akun: nama,
        tipe,
        normal_balance: normalBalance,
        total_debit: 0,
        total_kredit: 0,
        saldo: 0,
        entries: [],
      });
    }
    return ledgerMap.get(kode);
  };

  const postEntry = (tx, kode, nama, tipe, normalBalance, debit, kredit) => {
    if (includeDetails) {
      journal.push({
        tx_id: tx.id,
        tanggal: tx.tanggal,
        kode_akun: kode,
        nama_akun: nama,
        uraian: `${tx.sheet_name} - ${tx.pos_item}${tx.keterangan ? ` (${tx.keterangan})` : ''}`,
        metode: tx.metode,
        debit,
        kredit,
      });
    }

    const acc = ensureAccount(kode, nama, tipe, normalBalance);
    acc.total_debit += debit;
    acc.total_kredit += kredit;
    const rawSaldo =
      normalBalance === 'Debit'
        ? acc.total_debit - acc.total_kredit
        : acc.total_kredit - acc.total_debit;
    acc.saldo = rawSaldo;
    if (includeDetails) {
      acc.entries.push({
        tanggal: tx.tanggal,
        uraian: `${tx.sheet_name} - ${tx.pos_item}`,
        keterangan: tx.keterangan || '-',
        debit,
        kredit,
        saldo: rawSaldo,
      });
    }
  };

  let cashInOperasi = 0;
  let cashOutOperasi = 0;
  let cashOutInvestasi = 0;

  for (const tx of transactions) {
    const isTransfer = tx.metode === 'Transfer';
    const cashKode = isTransfer ? '1110' : '1111';
    const cashNama = isTransfer ? 'Bank (Transfer)' : 'Kas (Tunai)';
    const amount = Number(tx.nominal);

    if (tx.type === 'pendapatan') {
      postEntry(tx, cashKode, cashNama, 'Aset Lancar', 'Debit', amount, 0);
      postEntry(tx, tx.kode_akun, tx.category_name, 'Pendapatan', 'Kredit', 0, amount);
      cashInOperasi += amount;
    } else {
      const isCapex = tx.kode_akun === '1200';
      const accountType = isCapex ? 'Aset Tetap' : 'Beban';
      postEntry(tx, tx.kode_akun, tx.category_name, accountType, 'Debit', amount, 0);
      postEntry(tx, cashKode, cashNama, 'Aset Lancar', 'Debit', 0, amount);
      if (isCapex) {
        cashOutInvestasi += amount;
      } else {
        cashOutOperasi += amount;
      }
    }
  }

  const ledger = Array.from(ledgerMap.values()).sort((a, b) =>
    a.kode_akun.localeCompare(b.kode_akun)
  );

  // Neraca Saldo (Trial Balance)
  let tbTotalDebit = 0;
  let tbTotalKredit = 0;
  const trialBalance = ledger.map((acc) => {
    const net = acc.total_debit - acc.total_kredit;
    const debit = net > 0 ? net : 0;
    const kredit = net < 0 ? Math.abs(net) : 0;
    tbTotalDebit += debit;
    tbTotalKredit += kredit;
    return {
      kode_akun: acc.kode_akun,
      nama_akun: acc.nama_akun,
      tipe: acc.tipe,
      debit,
      kredit,
    };
  });

  // Laporan Aktivitas (ISAK 35)
  const pendapatanItems = ledger
    .filter((a) => a.tipe === 'Pendapatan')
    .map((a) => ({ kode_akun: a.kode_akun, nama_akun: a.nama_akun, jumlah: a.saldo }));
  const bebanItems = ledger
    .filter((a) => a.tipe === 'Beban')
    .map((a) => ({ kode_akun: a.kode_akun, nama_akun: a.nama_akun, jumlah: a.saldo }));

  const totalPendapatan = pendapatanItems.reduce((s, x) => s + x.jumlah, 0);
  const totalBeban = bebanItems.reduce((s, x) => s + x.jumlah, 0);
  const surplusDefisit = totalPendapatan - totalBeban;

  // Laporan Posisi Keuangan / Neraca (ISAK 35)
  const bankAcc = ledger.find((a) => a.kode_akun === '1110');
  const kasAcc = ledger.find((a) => a.kode_akun === '1111');
  const capexAcc = ledger.find((a) => a.kode_akun === '1200');

  const saldoBank = bankAcc ? bankAcc.saldo : 0;
  const saldoKas = kasAcc ? kasAcc.saldo : 0;
  const saldoAsetTetap = capexAcc ? capexAcc.saldo : 0;
  const totalAsetLancar = saldoBank + saldoKas;
  const totalAset = totalAsetLancar + saldoAsetTetap;

  // Arus Kas (ISAK 35)
  const arusKasOperasiBersih = cashInOperasi - cashOutOperasi;
  const arusKasInvestasiBersih = -cashOutInvestasi;
  const kenaikanKasBersih = arusKasOperasiBersih + arusKasInvestasiBersih;

  return {
    periode: {
      start_date: startDate || null,
      end_date: endDate || null,
      jumlah_transaksi: transactions.length,
    },
    jurnal: journal,
    buku_besar: ledger,
    neraca_saldo: {
      rows: trialBalance,
      total_debit: tbTotalDebit,
      total_kredit: tbTotalKredit,
      seimbang: tbTotalDebit === tbTotalKredit,
    },
    laporan_aktivitas: {
      pendapatan: pendapatanItems,
      total_pendapatan: totalPendapatan,
      beban: bebanItems,
      total_beban: totalBeban,
      surplus_defisit: surplusDefisit,
    },
    posisi_keuangan: {
      aset_lancar: [
        { kode_akun: '1110', nama_akun: 'Bank (Transfer)', jumlah: saldoBank },
        { kode_akun: '1111', nama_akun: 'Kas (Tunai)', jumlah: saldoKas },
      ],
      total_aset_lancar: totalAsetLancar,
      aset_tetap: [
        { kode_akun: '1200', nama_akun: 'Sarana dan Prasarana (Capex)', jumlah: saldoAsetTetap },
      ],
      total_aset_tetap: saldoAsetTetap,
      total_aset: totalAset,
      liabilitas: 0,
      aset_neto_tanpa_pembatasan: surplusDefisit,
      total_liabilitas_aset_neto: surplusDefisit,
    },
    arus_kas: {
      operasi_masuk: cashInOperasi,
      operasi_keluar: cashOutOperasi,
      operasi_bersih: arusKasOperasiBersih,
      investasi_keluar: cashOutInvestasi,
      investasi_bersih: arusKasInvestasiBersih,
      kenaikan_kas_bersih: kenaikanKasBersih,
      posisi_bank: saldoBank,
      posisi_kas: saldoKas,
    },
  };
}
