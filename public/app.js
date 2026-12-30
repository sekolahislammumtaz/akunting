const state = {
  user: null,
  categories: [],
  transactions: [],
  report: null,
  activeTab: 'dashboard',
  activeRepTab: 'aktivitas',
  charts: { income: null, expense: null },
};

const TAB_TITLES = {
  dashboard: 'Ringkasan RKAS',
  pendapatan: 'Pendapatan',
  pengeluaran: 'Pengeluaran',
  pos: 'Pos Anggaran',
  laporan: 'Laporan Akuntansi',
};

const fmtRp = (num) =>
  new Intl.NumberFormat('id-ID', {
    style: 'currency',
    currency: 'IDR',
    maximumFractionDigits: 0,
  }).format(Number(num || 0));

const fmtThousands = (raw) => {
  const digits = String(raw ?? '').replace(/\D/g, '');
  if (!digits) return '';
  return digits.replace(/\B(?=(\d{3})+(?!\d))/g, '.');
};

const parseNominal = (formatted) => Number(String(formatted ?? '').replace(/\./g, ''));

const fmtDateId = (iso) => {
  if (!iso || !iso.includes('-')) return iso || '-';
  const [y, m, d] = iso.split('-');
  return `${d}-${m}-${y}`;
};

const escapeHtml = (str) =>
  String(str ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');

async function api(url, options = {}) {
  const res = await fetch(url, options);
  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    throw new Error(data.error || `Permintaan gagal (${res.status}). Coba lagi.`);
  }
  return data;
}

function setTodayDefaults() {
  const today = new Date().toISOString().slice(0, 10);
  const monthStart = `${today.slice(0, 8)}01`;
  document.querySelectorAll('input[type="date"]').forEach((el) => {
    if (el.id === 'rep-start' || el.id === 'rep-end') return;
    if (!el.value) {
      el.value = el.id === 'print-start' ? monthStart : today;
    }
  });
}

// --- AUTENTIKASI & TAMPILAN ---
async function checkSession() {
  try {
    const { user } = await api('/api/me');
    state.user = user;
    await showApp();
  } catch {
    showLogin();
  }
}

function showLogin() {
  state.user = null;
  document.getElementById('login-view').classList.remove('hidden');
  document.getElementById('app-view').classList.add('hidden');
}

async function showApp() {
  document.getElementById('login-view').classList.add('hidden');
  document.getElementById('app-view').classList.remove('hidden');

  document.getElementById('user-name').textContent = state.user.name;
  const badge = document.getElementById('user-role-badge');
  const pill = document.getElementById('user-role-pill');

  if (state.user.role === 'akuntan') {
    badge.textContent = 'Akuntan · Pendapatan & Laporan';
    badge.className = 'text-xs font-medium text-gold-400 mt-0.5 truncate';
    pill.textContent = 'Akuntan';
    pill.className = 'inline-flex items-center gap-1.5 rounded-full px-3 py-1 text-xs font-semibold bg-navy-900 text-gold-400';
  } else {
    badge.textContent = 'Admin Sekolah · Pengeluaran';
    badge.className = 'text-xs font-medium text-gold-400 mt-0.5 truncate';
    pill.textContent = 'Admin Sekolah';
    pill.className = 'inline-flex items-center gap-1.5 rounded-full px-3 py-1 text-xs font-semibold bg-gold-400 text-navy-950';
  }

  applyRoleVisibility();
  setTodayDefaults();
  await refreshAll();
  switchTab(state.user.role === 'akuntan' ? 'dashboard' : 'pengeluaran');
}

function applyRoleVisibility() {
  const role = state.user.role;
  const isAdmin = role === 'admin';
  document.querySelectorAll('.tab-btn').forEach((btn) => {
    const allowed = btn.dataset.role.split(',').includes(role);
    btn.classList.toggle('hidden', !allowed);
  });

  document.getElementById('exp-form-card').classList.toggle('hidden', !isAdmin);
  document.getElementById('exp-print-card').classList.toggle('hidden', !isAdmin);
  document.getElementById('exp-readonly-banner').classList.toggle('hidden', isAdmin);
}

function switchTab(tabName) {
  state.activeTab = tabName;
  document.getElementById('page-title').textContent = TAB_TITLES[tabName] || 'Akunting Mumtaz';
  document.querySelectorAll('.tab-panel').forEach((p) => p.classList.add('hidden'));
  document.getElementById(`tab-${tabName}`).classList.remove('hidden');

  document.querySelectorAll('.tab-btn').forEach((btn) => {
    if (btn.classList.contains('hidden')) return;
    const active = btn.dataset.tab === tabName;
    if (active) {
      btn.className =
        'tab-btn flex items-center gap-2.5 px-3.5 py-2.5 rounded-lg text-sm font-semibold transition whitespace-nowrap cursor-pointer text-left bg-navy-800 text-gold-400 border-l-4 border-gold-400';
    } else {
      btn.className =
        'tab-btn flex items-center gap-2.5 px-3.5 py-2.5 rounded-lg text-sm font-medium transition whitespace-nowrap cursor-pointer text-left text-slate-300 hover:bg-navy-900 hover:text-white';
    }
  });
}

// --- MUAT & TAMPILKAN DATA ---
async function refreshAll() {
  const isAkuntan = state.user.role === 'akuntan';
  if (isAkuntan) {
    const [dashRes, catRes, txRes] = await Promise.all([
      api('/api/dashboard'),
      api('/api/categories'),
      api('/api/transactions'),
    ]);
    state.categories = catRes.categories;
    state.transactions = txRes.transactions;
    renderDashboard(dashRes.summary);
    renderCharts();
    populateCategorySelects();
    renderTransactions();
    renderPosCards();
    await loadAccountingReport();
  } else {
    const [catRes, txRes] = await Promise.all([
      api('/api/categories?type=pengeluaran'),
      api('/api/transactions?type=pengeluaran'),
    ]);
    state.categories = catRes.categories;
    state.transactions = txRes.transactions;
    populateCategorySelects();
    renderTransactions();
  }
}

async function loadAccountingReport() {
  if (state.user?.role !== 'akuntan') return;
  const start = document.getElementById('rep-start').value;
  const end = document.getElementById('rep-end').value;
  const qs = new URLSearchParams();
  if (start) qs.set('start_date', start);
  if (end) qs.set('end_date', end);

  const { report } = await api(`/api/reports/accounting?${qs.toString()}`);
  state.report = report;
  renderAccountingReport();
}

function renderAccountingReport() {
  const r = state.report;
  if (!r) return;

  document.querySelectorAll('.rep-tab-btn').forEach((btn) => {
    const active = btn.dataset.repTab === state.activeRepTab;
    btn.className = active
      ? 'rep-tab-btn px-3.5 py-2 rounded-lg text-xs font-semibold cursor-pointer transition bg-navy-900 text-gold-400'
      : 'rep-tab-btn px-3.5 py-2 rounded-lg text-xs font-semibold cursor-pointer transition bg-white border border-slate-200 text-slate-700 hover:border-navy-700';
  });

  const container = document.getElementById('rep-content');
  const tab = state.activeRepTab;

  if (tab === 'aktivitas') {
    const la = r.laporan_aktivitas;
    container.innerHTML = `
      <div class="bg-white rounded-xl border border-slate-200 shadow-xs overflow-hidden">
        <div class="px-5 py-3.5 bg-navy-900 text-white flex justify-between items-center">
          <span class="font-semibold text-sm">Laporan Aktivitas (ISAK 35)</span>
          <span class="text-xs text-gold-400">${r.periode.jumlah_transaksi} transaksi</span>
        </div>
        <div class="p-5 space-y-5 text-sm">
          <div>
            <h3 class="font-bold text-navy-900 border-b border-slate-200 pb-1.5 mb-2">Pendapatan Tanpa Pembatasan</h3>
            ${
              la.pendapatan.length === 0
                ? `<p class="text-xs text-slate-500 py-2">Belum ada pendapatan tercatat pada periode ini.</p>`
                : la.pendapatan
                    .map(
                      (p) =>
                        `<div class="flex justify-between py-1.5 border-b border-slate-100"><span><span class="font-mono text-xs text-slate-500 mr-2">${escapeHtml(p.kode_akun)}</span>${escapeHtml(p.nama_akun)}</span><span class="font-mono tabular-nums font-medium">${fmtRp(p.jumlah)}</span></div>`
                    )
                    .join('')
            }
            <div class="flex justify-between pt-2 font-bold text-navy-900">
              <span>Total Pendapatan</span>
              <span class="font-mono tabular-nums">${fmtRp(la.total_pendapatan)}</span>
            </div>
          </div>
          <div>
            <h3 class="font-bold text-navy-900 border-b border-slate-200 pb-1.5 mb-2">Beban Operasional & Program</h3>
            ${
              la.beban.length === 0
                ? `<p class="text-xs text-slate-500 py-2">Belum ada beban tercatat pada periode ini.</p>`
                : la.beban
                    .map(
                      (b) =>
                        `<div class="flex justify-between py-1.5 border-b border-slate-100"><span><span class="font-mono text-xs text-slate-500 mr-2">${escapeHtml(b.kode_akun)}</span>${escapeHtml(b.nama_akun)}</span><span class="font-mono tabular-nums font-medium">${fmtRp(b.jumlah)}</span></div>`
                    )
                    .join('')
            }
            <div class="flex justify-between pt-2 font-bold text-navy-900">
              <span>Total Beban</span>
              <span class="font-mono tabular-nums">${fmtRp(la.total_beban)}</span>
            </div>
          </div>
          <div class="rounded-lg bg-navy-50 border border-navy-200 p-4 flex justify-between items-center font-bold text-base">
            <span class="text-navy-900">Surplus / (Defisit) Periode Berjalan</span>
            <span class="font-mono tabular-nums ${la.surplus_defisit >= 0 ? 'text-emerald-700' : 'text-rose-700'}">${fmtRp(la.surplus_defisit)}</span>
          </div>
        </div>
      </div>
    `;
  } else if (tab === 'neraca') {
    const pk = r.posisi_keuangan;
    container.innerHTML = `
      <div class="bg-white rounded-xl border border-slate-200 shadow-xs overflow-hidden">
        <div class="px-5 py-3.5 bg-navy-900 text-white">
          <span class="font-semibold text-sm">Laporan Posisi Keuangan / Neraca (ISAK 35)</span>
        </div>
        <div class="p-5 grid grid-cols-1 md:grid-cols-2 gap-6 text-sm">
          <div class="space-y-3">
            <h3 class="font-bold text-navy-900 border-b border-slate-200 pb-1.5">ASET</h3>
            <div class="text-xs font-semibold text-slate-500 uppercase">Aset Lancar</div>
            ${pk.aset_lancar
              .map(
                (a) =>
                  `<div class="flex justify-between py-1 border-b border-slate-100"><span><span class="font-mono text-xs text-slate-500 mr-2">${a.kode_akun}</span>${escapeHtml(a.nama_akun)}</span><span class="font-mono tabular-nums">${fmtRp(a.jumlah)}</span></div>`
              )
              .join('')}
            <div class="text-xs font-semibold text-slate-500 uppercase pt-2">Aset Tetap</div>
            ${pk.aset_tetap
              .map(
                (a) =>
                  `<div class="flex justify-between py-1 border-b border-slate-100"><span><span class="font-mono text-xs text-slate-500 mr-2">${a.kode_akun}</span>${escapeHtml(a.nama_akun)}</span><span class="font-mono tabular-nums">${fmtRp(a.jumlah)}</span></div>`
              )
              .join('')}
            <div class="flex justify-between pt-3 font-bold text-navy-900 text-base border-t border-navy-200">
              <span>Total Aset</span>
              <span class="font-mono tabular-nums">${fmtRp(pk.total_aset)}</span>
            </div>
          </div>
          <div class="space-y-3">
            <h3 class="font-bold text-navy-900 border-b border-slate-200 pb-1.5">LIABILITAS & ASET NETO</h3>
            <div class="flex justify-between py-1 border-b border-slate-100">
              <span>Liabilitas Jangka Pendek</span>
              <span class="font-mono tabular-nums">${fmtRp(pk.liabilitas)}</span>
            </div>
            <div class="flex justify-between py-1 border-b border-slate-100">
              <span>Aset Neto Tanpa Pembatasan</span>
              <span class="font-mono tabular-nums">${fmtRp(pk.aset_neto_tanpa_pembatasan)}</span>
            </div>
            <div class="flex justify-between pt-3 font-bold text-navy-900 text-base border-t border-navy-200">
              <span>Total Liabilitas & Aset Neto</span>
              <span class="font-mono tabular-nums">${fmtRp(pk.total_liabilitas_aset_neto)}</span>
            </div>
          </div>
        </div>
      </div>
    `;
  } else if (tab === 'aruskas') {
    const ak = r.arus_kas;
    container.innerHTML = `
      <div class="bg-white rounded-xl border border-slate-200 shadow-xs overflow-hidden">
        <div class="px-5 py-3.5 bg-navy-900 text-white">
          <span class="font-semibold text-sm">Laporan Arus Kas (ISAK 35)</span>
        </div>
        <div class="p-5 space-y-4 text-sm">
          <div class="flex justify-between py-1.5 border-b border-slate-100"><span>Penerimaan Kas Operasi (Pendapatan)</span><span class="font-mono tabular-nums text-emerald-700 font-semibold">${fmtRp(ak.operasi_masuk)}</span></div>
          <div class="flex justify-between py-1.5 border-b border-slate-100"><span>Pengeluaran Kas Operasi (Beban)</span><span class="font-mono tabular-nums text-rose-700 font-semibold">${fmtRp(-ak.operasi_keluar)}</span></div>
          <div class="flex justify-between py-2 font-bold text-navy-900 bg-slate-50 px-3 rounded"><span>Arus Kas Bersih Aktivitas Operasi</span><span class="font-mono tabular-nums">${fmtRp(ak.operasi_bersih)}</span></div>
          <div class="flex justify-between py-1.5 border-b border-slate-100"><span>Arus Kas Aktivitas Investasi (Sarana & Prasarana)</span><span class="font-mono tabular-nums text-rose-700">${fmtRp(ak.investasi_bersih)}</span></div>
          <div class="flex justify-between py-3 px-4 rounded-lg bg-navy-900 text-white font-bold">
            <span class="text-gold-400">Kenaikan / (Penurunan) Kas Bersih</span>
            <span class="font-mono tabular-nums">${fmtRp(ak.kenaikan_kas_bersih)}</span>
          </div>
          <div class="grid grid-cols-1 sm:grid-cols-2 gap-3 pt-2 text-xs">
            <div class="rounded-lg border border-slate-200 p-3 flex justify-between"><span>Posisi Bank (Transfer)</span><strong class="font-mono">${fmtRp(ak.posisi_bank)}</strong></div>
            <div class="rounded-lg border border-slate-200 p-3 flex justify-between"><span>Posisi Kas (Tunai)</span><strong class="font-mono">${fmtRp(ak.posisi_kas)}</strong></div>
          </div>
        </div>
      </div>
    `;
  } else if (tab === 'neracasaldo') {
    const ns = r.neraca_saldo;
    container.innerHTML = `
      <div class="bg-white rounded-xl border border-slate-200 shadow-xs overflow-hidden">
        <div class="px-5 py-3.5 bg-navy-900 text-white flex justify-between items-center">
          <span class="font-semibold text-sm">Neraca Saldo (Trial Balance)</span>
          <span class="text-xs px-2.5 py-0.5 rounded-full ${ns.seimbang ? 'bg-gold-400 text-navy-950 font-semibold' : 'bg-rose-500 text-white'}">${ns.seimbang ? 'Seimbang' : 'Tidak Seimbang'}</span>
        </div>
        <div class="overflow-x-auto">
          <table class="w-full text-sm">
            <thead class="bg-slate-50 text-slate-600 text-xs uppercase">
              <tr>
                <th class="px-4 py-2.5 text-left">Kode</th>
                <th class="px-4 py-2.5 text-left">Nama Akun</th>
                <th class="px-4 py-2.5 text-left">Tipe</th>
                <th class="px-4 py-2.5 text-right">Debit</th>
                <th class="px-4 py-2.5 text-right">Kredit</th>
              </tr>
            </thead>
            <tbody class="divide-y divide-slate-100">
              ${
                ns.rows.length === 0
                  ? `<tr><td colspan="5" class="px-4 py-6 text-center text-slate-500">Belum ada saldo akun pada periode ini.</td></tr>`
                  : ns.rows
                      .map(
                        (row) => `
                  <tr>
                    <td class="px-4 py-2.5 font-mono text-xs">${escapeHtml(row.kode_akun)}</td>
                    <td class="px-4 py-2.5 font-medium">${escapeHtml(row.nama_akun)}</td>
                    <td class="px-4 py-2.5 text-xs text-slate-500">${escapeHtml(row.tipe)}</td>
                    <td class="px-4 py-2.5 text-right font-mono tabular-nums">${row.debit ? fmtRp(row.debit) : '-'}</td>
                    <td class="px-4 py-2.5 text-right font-mono tabular-nums">${row.kredit ? fmtRp(row.kredit) : '-'}</td>
                  </tr>`
                      )
                      .join('')
              }
            </tbody>
            <tfoot class="bg-navy-50 font-bold text-navy-900">
              <tr>
                <td colspan="3" class="px-4 py-3">TOTAL NERACA SALDO</td>
                <td class="px-4 py-3 text-right font-mono tabular-nums">${fmtRp(ns.total_debit)}</td>
                <td class="px-4 py-3 text-right font-mono tabular-nums">${fmtRp(ns.total_kredit)}</td>
              </tr>
            </tfoot>
          </table>
        </div>
      </div>
    `;
  } else if (tab === 'bukubesar') {
    container.innerHTML =
      r.buku_besar.length === 0
        ? `<div class="bg-white rounded-xl border border-slate-200 p-8 text-center text-slate-500 text-sm">Belum ada mutasi buku besar pada periode ini.</div>`
        : r.buku_besar
            .map(
              (acc) => `
          <div class="bg-white rounded-xl border border-slate-200 shadow-xs overflow-hidden">
            <div class="px-5 py-3 bg-navy-900 text-white flex flex-wrap justify-between items-center gap-2">
              <div class="font-semibold text-sm"><span class="font-mono text-gold-400 mr-2">${escapeHtml(acc.kode_akun)}</span>${escapeHtml(acc.nama_akun)}</div>
              <div class="text-xs text-slate-300">${escapeHtml(acc.tipe)} · Saldo Akhir: <strong class="text-gold-400 font-mono">${fmtRp(acc.saldo)}</strong></div>
            </div>
            <div class="overflow-x-auto">
              <table class="w-full text-xs">
                <thead class="bg-slate-50 text-slate-600 uppercase">
                  <tr>
                    <th class="px-4 py-2 text-left">Tanggal</th>
                    <th class="px-4 py-2 text-left">Uraian</th>
                    <th class="px-4 py-2 text-right">Debit</th>
                    <th class="px-4 py-2 text-right">Kredit</th>
                    <th class="px-4 py-2 text-right">Saldo</th>
                  </tr>
                </thead>
                <tbody class="divide-y divide-slate-100">
                  ${acc.entries
                    .map(
                      (e) => `
                    <tr>
                      <td class="px-4 py-2 font-mono whitespace-nowrap">${escapeHtml(fmtDateId(e.tanggal))}</td>
                      <td class="px-4 py-2">${escapeHtml(e.uraian)} <span class="text-slate-400">(${escapeHtml(e.keterangan)})</span></td>
                      <td class="px-4 py-2 text-right font-mono tabular-nums">${e.debit ? fmtRp(e.debit) : '-'}</td>
                      <td class="px-4 py-2 text-right font-mono tabular-nums">${e.kredit ? fmtRp(e.kredit) : '-'}</td>
                      <td class="px-4 py-2 text-right font-mono tabular-nums font-semibold">${fmtRp(e.saldo)}</td>
                    </tr>`
                    )
                    .join('')}
                </tbody>
              </table>
            </div>
          </div>`
            )
            .join('');
  } else if (tab === 'jurnal') {
    container.innerHTML = `
      <div class="bg-white rounded-xl border border-slate-200 shadow-xs overflow-hidden">
        <div class="px-5 py-3.5 bg-navy-900 text-white">
          <span class="font-semibold text-sm">Jurnal Umum (Double-Entry)</span>
        </div>
        <div class="overflow-x-auto">
          <table class="w-full text-xs">
            <thead class="bg-slate-50 text-slate-600 uppercase">
              <tr>
                <th class="px-4 py-2.5 text-left">Tanggal</th>
                <th class="px-4 py-2.5 text-left">Kode & Akun</th>
                <th class="px-4 py-2.5 text-left">Uraian</th>
                <th class="px-4 py-2.5 text-right">Debit</th>
                <th class="px-4 py-2.5 text-right">Kredit</th>
              </tr>
            </thead>
            <tbody class="divide-y divide-slate-100">
              ${
                r.jurnal.length === 0
                  ? `<tr><td colspan="5" class="px-4 py-6 text-center text-slate-500">Belum ada entri jurnal pada periode ini.</td></tr>`
                  : r.jurnal
                      .map(
                        (j) => `
                  <tr>
                    <td class="px-4 py-2 font-mono whitespace-nowrap">${escapeHtml(fmtDateId(j.tanggal))}</td>
                    <td class="px-4 py-2 ${j.kredit > 0 ? 'pl-8 text-slate-600' : 'font-semibold text-navy-900'}"><span class="font-mono mr-1.5">${escapeHtml(j.kode_akun)}</span>${escapeHtml(j.nama_akun)}</td>
                    <td class="px-4 py-2 text-slate-600">${escapeHtml(j.uraian)}</td>
                    <td class="px-4 py-2 text-right font-mono tabular-nums">${j.debit ? fmtRp(j.debit) : '-'}</td>
                    <td class="px-4 py-2 text-right font-mono tabular-nums">${j.kredit ? fmtRp(j.kredit) : '-'}</td>
                  </tr>`
                      )
                      .join('')
              }
            </tbody>
          </table>
        </div>
      </div>
    `;
  }
}

function renderDashboard(s) {
  document.getElementById('kpi-real-inc').textContent = fmtRp(s.realisasi_pendapatan);
  document.getElementById('kpi-pagu-inc').textContent = `Pagu 100%: ${fmtRp(s.pagu_pendapatan_100)} · 85%: ${fmtRp(s.pagu_pendapatan_85)}`;

  document.getElementById('kpi-real-exp').textContent = fmtRp(s.realisasi_pengeluaran);
  document.getElementById('kpi-pagu-exp').textContent = `Pagu RKAS: ${fmtRp(s.pagu_pengeluaran)}`;

  document.getElementById('kpi-saldo').textContent = fmtRp(s.saldo_kas);
  document.getElementById('kpi-surplus-85').textContent = fmtRp(s.proyeksi_surplus_85);
  document.getElementById('kpi-surplus-100').textContent = `Skenario 100%: ${fmtRp(s.proyeksi_surplus_100)}`;

  const renderRows = (type, elId) => {
    const cats = state.categories.filter((c) => c.type === type);
    const tbody = document.getElementById(elId);
    tbody.innerHTML = cats
      .map((c) => {
        const pct = c.pagu_100 > 0 ? ((c.realisasi / c.pagu_100) * 100).toFixed(1) : '0.0';
        return `
          <tr class="hover:bg-navy-50/50 transition">
            <td class="px-4 py-2.5">
              <div class="font-semibold text-navy-900">${escapeHtml(c.sheet_name)}</div>
              <div class="text-xs text-slate-500">${escapeHtml(c.display_name)} · <span class="font-mono">${escapeHtml(c.kode_akun)}</span></div>
            </td>
            <td class="px-4 py-2.5 text-right tabular-nums font-mono text-xs text-slate-700">${fmtRp(c.pagu_100)}</td>
            <td class="px-4 py-2.5 text-right tabular-nums font-mono text-xs font-semibold text-navy-900">${fmtRp(c.realisasi)}</td>
            <td class="px-4 py-2.5 text-right tabular-nums text-xs text-slate-600">${pct}%</td>
          </tr>
        `;
      })
      .join('');
  };

  renderRows('pendapatan', 'dash-inc-body');
  renderRows('pengeluaran', 'dash-exp-body');
}

function renderCharts() {
  if (typeof Chart === 'undefined') return;

  const incCats = state.categories.filter((c) => c.type === 'pendapatan' && c.pagu_100 > 0);
  const expCats = state.categories.filter((c) => c.type === 'pengeluaran').slice(0, 6);

  if (state.charts.income) state.charts.income.destroy();
  if (state.charts.expense) state.charts.expense.destroy();

  const incCanvas = document.getElementById('chart-income');
  state.charts.income = new Chart(incCanvas, {
    type: 'doughnut',
    data: {
      labels: incCats.map((c) => c.sheet_name),
      datasets: [
        {
          data: incCats.map((c) => c.pagu_100),
          backgroundColor: ['#0d1538', '#1e2c6b', '#eab308', '#3b82f6', '#ca8a04'],
          borderWidth: 2,
          borderColor: '#ffffff',
        },
      ],
    },
    options: {
      responsive: true,
      maintainAspectRatio: false,
      plugins: {
        legend: { position: 'right', labels: { boxWidth: 12, font: { family: 'Fira Sans', size: 11 } } },
      },
    },
  });

  const expCanvas = document.getElementById('chart-expense');
  state.charts.expense = new Chart(expCanvas, {
    type: 'bar',
    data: {
      labels: expCats.map((c) => c.sheet_name),
      datasets: [
        {
          label: 'Pagu',
          data: expCats.map((c) => c.pagu_100),
          backgroundColor: '#152052',
          borderRadius: 6,
        },
        {
          label: 'Realisasi',
          data: expCats.map((c) => c.realisasi),
          backgroundColor: '#eab308',
          borderRadius: 6,
        },
      ],
    },
    options: {
      responsive: true,
      maintainAspectRatio: false,
      plugins: {
        legend: { position: 'top', labels: { boxWidth: 12, font: { family: 'Fira Sans', size: 11 } } },
      },
      scales: {
        y: {
          ticks: {
            callback: (v) => `Rp ${(v / 1000000).toFixed(0)} jt`,
            font: { family: 'Fira Code', size: 10 },
          },
        },
        x: {
          ticks: { font: { family: 'Fira Sans', size: 11 } },
        },
      },
    },
  });
}

function populateCategorySelects() {
  const setupPair = (type, catSelectId, posSelectId, customInputId) => {
    const cats = state.categories.filter((c) => c.type === type);
    const catSelect = document.getElementById(catSelectId);
    const posSelect = document.getElementById(posSelectId);
    const customInput = document.getElementById(customInputId);
    if (!catSelect || cats.length === 0) return;

    const prevVal = catSelect.value;
    catSelect.innerHTML = cats
      .map(
        (c) =>
          `<option value="${c.id}">${escapeHtml(c.sheet_name)} · ${escapeHtml(c.display_name)} (${escapeHtml(c.kode_akun)})</option>`
      )
      .join('');
    if (prevVal && cats.some((c) => String(c.id) === prevVal)) {
      catSelect.value = prevVal;
    }

    const updatePosOptions = () => {
      const selected = cats.find((c) => String(c.id) === catSelect.value);
      const items = selected ? selected.pos_utama : [];
      posSelect.innerHTML =
        items.map((p) => `<option value="${escapeHtml(p)}">${escapeHtml(p)}</option>`).join('') +
        `<option value="__custom__">+ Tulis Pos Lainnya...</option>`;
      customInput.classList.add('hidden');
      customInput.value = '';
    };

    catSelect.onchange = updatePosOptions;
    posSelect.onchange = () => {
      const isCustom = posSelect.value === '__custom__';
      customInput.classList.toggle('hidden', !isCustom);
      if (isCustom) customInput.focus();
    };

    updatePosOptions();
  };

  if (state.user.role === 'akuntan') {
    setupPair('pendapatan', 'inc-category', 'inc-pos-select', 'inc-pos-custom');
  } else {
    setupPair('pengeluaran', 'exp-category', 'exp-pos-select', 'exp-pos-custom');
  }
}

function renderTransactions() {
  if (state.user.role === 'akuntan') {
    const incQuery = document.getElementById('inc-search').value.trim().toLowerCase();
    const incRows = state.transactions.filter((t) => {
      if (t.type !== 'pendapatan') return false;
      if (!incQuery) return true;
      return (
        t.sheet_name.toLowerCase().includes(incQuery) ||
        t.pos_item.toLowerCase().includes(incQuery) ||
        (t.keterangan || '').toLowerCase().includes(incQuery)
      );
    });

    document.getElementById('inc-table-body').innerHTML =
      incRows.length === 0
        ? `<tr><td colspan="6" class="px-4 py-8 text-center text-slate-500">Belum ada catatan pendapatan. Isi formulir di atas untuk menambah data.</td></tr>`
        : incRows
            .map(
              (t) => `
            <tr class="hover:bg-navy-50/40 transition">
              <td class="px-4 py-3 whitespace-nowrap text-slate-700 tabular-nums font-mono text-xs">${escapeHtml(fmtDateId(t.tanggal))}</td>
              <td class="px-4 py-3">
                <span class="inline-block rounded-md bg-navy-900 text-gold-400 px-2 py-0.5 text-xs font-semibold">${escapeHtml(t.sheet_name)}</span>
                <div class="text-xs text-slate-500 mt-0.5 font-mono">Akun ${escapeHtml(t.kode_akun)}</div>
              </td>
              <td class="px-4 py-3">
                <div class="font-medium text-navy-900">${escapeHtml(t.pos_item)}</div>
                <div class="text-xs text-slate-500">${escapeHtml(t.keterangan || '-')}</div>
              </td>
              <td class="px-4 py-3 text-xs text-slate-600">
                <div>${escapeHtml(t.unit_jenjang)}</div>
                <div>${escapeHtml(t.metode)}</div>
              </td>
              <td class="px-4 py-3 text-right font-semibold text-emerald-700 tabular-nums font-mono whitespace-nowrap">${fmtRp(t.nominal)}</td>
              <td class="px-4 py-3 text-center">
                <button type="button" data-delete-id="${t.id}" data-delete-label="${escapeHtml(t.pos_item)}" class="text-xs text-rose-600 hover:underline cursor-pointer">Hapus</button>
              </td>
            </tr>
          `
            )
            .join('');
  }

  const isAdmin = state.user.role === 'admin';
  const expQuery = document.getElementById('exp-search').value.trim().toLowerCase();
  const expMonth = Number(document.getElementById('exp-filter-month').value);
  const expYear = Number(document.getElementById('exp-filter-year').value);
  
  const expRows = state.transactions.filter((t) => {
    if (t.type !== 'pengeluaran') return false;
    
    // Filter bulan/tahun
    const tDate = new Date(t.tanggal);
    if (tDate.getMonth() + 1 !== expMonth || tDate.getFullYear() !== expYear) return false;
    
    // Filter search
    if (!expQuery) return true;
    return (
      t.sheet_name.toLowerCase().includes(expQuery) ||
      t.pos_item.toLowerCase().includes(expQuery) ||
      (t.keterangan || '').toLowerCase().includes(expQuery)
    );
  });

  document.getElementById('exp-table-body').innerHTML =
    expRows.length === 0
      ? `<tr><td colspan="6" class="px-4 py-8 text-center text-slate-500">Belum ada catatan pengeluaran.${isAdmin ? ' Isi formulir di atas untuk menambah data.' : ''}</td></tr>`
      : expRows
          .map(
            (t) => `
          <tr class="hover:bg-gold-100/25 transition">
            <td class="px-4 py-3 whitespace-nowrap text-slate-700 tabular-nums font-mono text-xs">${escapeHtml(fmtDateId(t.tanggal))}</td>
            <td class="px-4 py-3">
              <span class="inline-block rounded-md bg-gold-400 text-navy-950 px-2 py-0.5 text-xs font-semibold">${escapeHtml(t.sheet_name)}</span>
              <div class="text-xs text-slate-500 mt-0.5 font-mono">Akun ${escapeHtml(t.kode_akun)}</div>
            </td>
            <td class="px-4 py-3">
              <div class="font-medium text-navy-900">${escapeHtml(t.pos_item)}</div>
              <div class="text-xs text-slate-500">${escapeHtml(t.keterangan || '-')} · ${escapeHtml(t.unit_jenjang)} (${escapeHtml(t.metode)})</div>
            </td>
            <td class="px-4 py-3 text-center">
              ${
                t.bukti_path
                  ? `<button type="button" data-zoom-src="${escapeHtml(t.bukti_path)}" data-zoom-title="${escapeHtml(t.pos_item)}" class="inline-block group cursor-pointer" title="Klik untuk perbesar bukti">
                      <img src="${escapeHtml(t.bukti_path)}" alt="Bukti ${escapeHtml(t.pos_item)}" class="w-14 h-14 object-cover rounded-lg border-2 border-navy-200 group-hover:border-gold-500 transition" />
                    </button>`
                  : `<span class="text-xs text-slate-400">Tanpa bukti</span>`
              }
              ${
                isAdmin
                  ? `<button type="button" data-upload-bukti-id="${t.id}" data-upload-bukti-label="${escapeHtml(t.pos_item)}" class="block mt-1 mx-auto text-xs text-navy-700 hover:underline cursor-pointer">${t.bukti_path ? 'Ganti' : 'Upload'}</button>`
                  : ''
              }
            </td>
            <td class="px-4 py-3 text-right font-semibold text-rose-700 tabular-nums font-mono whitespace-nowrap">${fmtRp(t.nominal)}</td>
            <td class="px-4 py-3 text-center">
              ${
                isAdmin
                  ? `<button type="button" data-delete-id="${t.id}" data-delete-label="${escapeHtml(t.pos_item)}" class="text-xs text-rose-600 hover:underline cursor-pointer">Hapus</button>`
                  : `<span class="text-xs text-slate-400">-</span>`
              }
            </td>
          </tr>
        `
          )
          .join('');
}

function renderPosCards() {
  const grid = document.getElementById('pos-cards-grid');
  grid.innerHTML = state.categories
    .map((c) => {
      const isInc = c.type === 'pendapatan';
      const badgeClass = isInc ? 'bg-navy-900 text-gold-400' : 'bg-gold-400 text-navy-950';
      const pct = c.pagu_100 > 0 ? Math.min(100, (c.realisasi / c.pagu_100) * 100).toFixed(1) : '0.0';
      return `
        <div class="bg-white rounded-xl border border-slate-200 p-4 shadow-xs flex flex-col justify-between gap-3 hover:border-navy-700 transition">
          <div>
            <div class="flex items-start justify-between gap-2">
              <span class="text-xs font-semibold px-2.5 py-0.5 rounded-md ${badgeClass}">${isInc ? 'Pendapatan' : 'Pengeluaran'} · ${escapeHtml(c.sheet_name)}</span>
              <span class="text-xs font-mono text-navy-700 bg-navy-50 px-1.5 py-0.5 rounded">Akun ${escapeHtml(c.kode_akun)}</span>
            </div>
            <h3 class="font-semibold text-navy-900 mt-2.5">${escapeHtml(c.display_name)}</h3>
            <div class="text-xs text-slate-500">${escapeHtml(c.cluster)}</div>
            <ul class="mt-3 space-y-1 text-xs text-slate-600 list-disc list-inside">
              ${c.pos_utama.map((p) => `<li>${escapeHtml(p)}</li>`).join('')}
            </ul>
          </div>
          <div class="pt-3 border-t border-slate-100 text-xs space-y-1">
            <div class="flex justify-between">
              <span class="text-slate-500">Pagu Anggaran:</span>
              <span class="font-semibold font-mono tabular-nums text-navy-900">${fmtRp(c.pagu_100)}</span>
            </div>
            <div class="flex justify-between">
              <span class="text-slate-500">Realisasi (${c.jumlah_transaksi}x):</span>
              <span class="font-semibold font-mono text-navy-900 tabular-nums">${fmtRp(c.realisasi)} (${pct}%)</span>
            </div>
          </div>
        </div>
      `;
    })
    .join('');
}

function showFeedback(elId, message, isError = false) {
  const el = document.getElementById(elId);
  el.textContent = message;
  el.className = isError
    ? 'mt-3 text-sm rounded-lg px-3 py-2 bg-rose-50 border border-rose-200 text-rose-700'
    : 'mt-3 text-sm rounded-lg px-3 py-2 bg-emerald-50 border border-emerald-200 text-emerald-700';
  el.classList.remove('hidden');
  setTimeout(() => el.classList.add('hidden'), 4500);
}

// --- FORMAT PEMISAH RIBUAN SAAT KETIK ---
document.querySelectorAll('.nominal-input').forEach((input) => {
  input.addEventListener('input', () => {
    input.value = fmtThousands(input.value);
  });
});

// --- EVENT LISTENERS ---
document.getElementById('login-form').addEventListener('submit', async (e) => {
  e.preventDefault();
  const errEl = document.getElementById('login-error');
  errEl.classList.add('hidden');
  const form = e.target;
  try {
    const { user } = await api('/api/login', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        username: form.username.value,
        password: form.password.value,
      }),
    });
    state.user = user;
    form.reset();
    await showApp();
  } catch (err) {
    errEl.textContent = err.message;
    errEl.classList.remove('hidden');
  }
});

document.querySelectorAll('[data-demo-user]').forEach((btn) => {
  btn.addEventListener('click', () => {
    const form = document.getElementById('login-form');
    form.username.value = btn.dataset.demoUser;
    form.password.value = btn.dataset.demoPass;
  });
});

const handleLogout = async () => {
  await api('/api/logout', { method: 'POST' });
  showLogin();
};
document.getElementById('logout-btn').addEventListener('click', handleLogout);

document.querySelectorAll('.tab-btn').forEach((btn) => {
  btn.addEventListener('click', () => switchTab(btn.dataset.tab));
});

document.querySelectorAll('.rep-tab-btn').forEach((btn) => {
  btn.addEventListener('click', () => {
    state.activeRepTab = btn.dataset.repTab;
    renderAccountingReport();
  });
});

document.getElementById('btn-rep-filter').addEventListener('click', async () => {
  try {
    await loadAccountingReport();
  } catch (err) {
    showFeedback('rep-msg', err.message, true);
  }
});

document.getElementById('btn-rep-reset').addEventListener('click', async () => {
  document.getElementById('rep-start').value = '';
  document.getElementById('rep-end').value = '';
  await loadAccountingReport();
});

document.getElementById('btn-export-acc-pdf').addEventListener('click', async () => {
  try {
    const start = document.getElementById('rep-start').value;
    const end = document.getElementById('rep-end').value;
    const qs = new URLSearchParams();
    if (start) qs.set('start_date', start);
    if (end) qs.set('end_date', end);
    const res = await fetch(`/api/reports/accounting-pdf?${qs.toString()}`);
    if (!res.ok) {
      const data = await res.json().catch(() => ({}));
      throw new Error(data.error || 'Gagal mengunduh PDF laporan.');
    }
    const blob = await res.blob();
    const blobUrl = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = blobUrl;
    a.download = `laporan-akuntansi-mumtaz.pdf`;
    document.body.appendChild(a);
    a.click();
    a.remove();
    URL.revokeObjectURL(blobUrl);
  } catch (err) {
    showFeedback('rep-msg', err.message, true);
  }
});

document.getElementById('inc-form').addEventListener('submit', async (e) => {
  e.preventDefault();
  const form = e.target;
  const posSelect = document.getElementById('inc-pos-select').value;
  const posCustom = document.getElementById('inc-pos-custom').value.trim();
  const posItem = posSelect === '__custom__' ? posCustom : posSelect;
  const nominalVal = parseNominal(form.nominal.value);

  if (!Number.isFinite(nominalVal) || nominalVal <= 0) {
    showFeedback('inc-msg', 'Nominal harus lebih dari 0.', true);
    return;
  }

  try {
    await api('/api/transactions', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        type: 'pendapatan',
        category_id: form.category_id.value,
        pos_item: posItem,
        unit_jenjang: form.unit_jenjang.value,
        tanggal: form.tanggal.value,
        nominal: nominalVal,
        metode: form.metode.value,
        keterangan: form.keterangan.value,
      }),
    });
    form.nominal.value = '';
    form.keterangan.value = '';
    showFeedback('inc-msg', 'Pendapatan tersimpan.');
    await refreshAll();
  } catch (err) {
    showFeedback('inc-msg', err.message, true);
  }
});

// Pratinjau berkas bukti (Gambar, PDF, & Kamera 1/4 A4)
const buktiInput = document.getElementById('exp-bukti');
const cameraFallbackInput = document.getElementById('exp-camera-fallback');
const previewWrap = document.getElementById('exp-preview-wrap');
const previewImg = document.getElementById('exp-preview-img');
const previewPdf = document.getElementById('exp-preview-pdf');
const previewName = document.getElementById('exp-preview-name');
let capturedCameraFile = null;

const setPreviewFile = (file, labelSuffix = 'Akan disimpan sebagai JPG 1080p') => {
  previewName.textContent = `${file.name} (${Math.round(file.size / 1024)} KB) · ${labelSuffix}`;
  previewWrap.classList.remove('hidden');

  if (file.type === 'application/pdf') {
    previewImg.classList.add('hidden');
    previewPdf.classList.remove('hidden');
  } else {
    previewPdf.classList.add('hidden');
    const reader = new FileReader();
    reader.onload = (ev) => {
      previewImg.src = ev.target.result;
      previewImg.classList.remove('hidden');
    };
    reader.readAsDataURL(file);
  }
};

const clearBuktiPreview = () => {
  buktiInput.value = '';
  cameraFallbackInput.value = '';
  capturedCameraFile = null;
  previewImg.src = '';
  previewImg.classList.add('hidden');
  previewPdf.classList.add('hidden');
  previewWrap.classList.add('hidden');
};

buktiInput.addEventListener('change', () => {
  const file = buktiInput.files?.[0];
  if (!file) {
    clearBuktiPreview();
    return;
  }
  capturedCameraFile = null;
  setPreviewFile(file);
});

cameraFallbackInput.addEventListener('change', () => {
  const file = cameraFallbackInput.files?.[0];
  if (!file) return;
  buktiInput.value = '';
  capturedCameraFile = file;
  setPreviewFile(file, 'Foto kamera · Akan disimpan sebagai JPG 1080p');
});

document.getElementById('exp-preview-clear').addEventListener('click', clearBuktiPreview);

// --- KAMERA BINGKAI 1/4 A4 (ANDROID & IOS) ---
const camModal = document.getElementById('camera-modal');
const camPermBox = document.getElementById('cam-permission-box');
const camLiveBox = document.getElementById('cam-live-box');
const camReviewBox = document.getElementById('cam-review-box');
const camErrBox = document.getElementById('cam-error-box');
const camErrText = document.getElementById('cam-error-text');
const camVideo = document.getElementById('cam-video');
const camCapturedImg = document.getElementById('cam-captured-img');

let camStream = null;
let camFacing = 'environment';
let pendingCamBlob = null;

function stopCameraStream() {
  if (camStream) {
    camStream.getTracks().forEach((t) => t.stop());
    camStream = null;
  }
  camVideo.srcObject = null;
}

function showCamStep(step) {
  camPermBox.classList.toggle('hidden', step !== 'permission');
  camLiveBox.classList.toggle('hidden', step !== 'live');
  camReviewBox.classList.toggle('hidden', step !== 'review');
  camErrBox.classList.toggle('hidden', step !== 'error');
}

async function startCamera() {
  stopCameraStream();
  if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) {
    camErrText.textContent =
      'Kamera web langsung membutuhkan koneksi aman (HTTPS atau localhost). Gunakan tombol di bawah untuk membuka kamera bawaan perangkat Android/iOS Anda.';
    showCamStep('error');
    return;
  }

  try {
    try {
      camStream = await navigator.mediaDevices.getUserMedia({
        video: {
          facingMode: { ideal: camFacing },
          width: { ideal: 1920 },
          height: { ideal: 1080 },
        },
        audio: false,
      });
    } catch (innerErr) {
      if (innerErr.name === 'OverconstrainedError') {
        camStream = await navigator.mediaDevices.getUserMedia({ video: true, audio: false });
      } else {
        throw innerErr;
      }
    }

    camVideo.srcObject = camStream;
    await camVideo.play();
    showCamStep('live');
  } catch (err) {
    if (err.name === 'NotAllowedError' || err.name === 'PermissionDeniedError') {
      camErrText.textContent =
        'Izin kamera ditolak. Di Android Chrome: ketuk ikon gembok di bilah alamat lalu izinkan Kamera. Di iOS Safari: buka Pengaturan > Safari > Kamera lalu izinkan akses, atau gunakan kamera bawaan HP di bawah.';
    } else if (err.name === 'NotFoundError' || err.name === 'DevicesNotFoundError') {
      camErrText.textContent = 'Kamera tidak ditemukan pada perangkat ini.';
    } else {
      camErrText.textContent = `Gagal membuka kamera (${err.message}). Anda dapat menggunakan kamera bawaan HP di bawah.`;
    }
    showCamStep('error');
  }
}

document.getElementById('btn-open-camera').addEventListener('click', () => {
  cameraContext = 'new-transaction';
  pendingCamBlob = null;
  showCamStep('permission');
  camModal.classList.remove('hidden');
});

document.getElementById('btn-request-cam').addEventListener('click', startCamera);

document.getElementById('btn-cam-switch').addEventListener('click', () => {
  camFacing = camFacing === 'environment' ? 'user' : 'environment';
  startCamera();
});

document.getElementById('btn-cam-capture').addEventListener('click', () => {
  const vw = camVideo.videoWidth;
  const vh = camVideo.videoHeight;
  if (!vw || !vh) return;

  // Potong sesuai rasio 1/4 A4 (210 : 297) agar pas saat dicetak 4 bukti per halaman
  const targetRatio = 210 / 297;
  const videoRatio = vw / vh;
  let sx = 0;
  let sy = 0;
  let sw = vw;
  let sh = vh;

  if (videoRatio > targetRatio) {
    sw = Math.round(vh * targetRatio);
    sx = Math.round((vw - sw) / 2);
  } else {
    sh = Math.round(vw / targetRatio);
    sy = Math.round((vh - sh) / 2);
  }

  // Maksimal 1080p tanpa upscale jika resolusi kamera lebih kecil
  const scale = Math.min(1, 1080 / sh, 764 / sw);
  const outW = Math.round(sw * scale);
  const outH = Math.round(sh * scale);

  const canvas = document.createElement('canvas');
  canvas.width = outW;
  canvas.height = outH;
  const ctx = canvas.getContext('2d');
  ctx.drawImage(camVideo, sx, sy, sw, sh, 0, 0, outW, outH);

  canvas.toBlob(
    (blob) => {
      if (!blob) return;
      pendingCamBlob = blob;
      camCapturedImg.src = URL.createObjectURL(blob);
      stopCameraStream();
      showCamStep('review');
    },
    'image/jpeg',
    0.85
  );
});

document.getElementById('btn-cam-retake').addEventListener('click', () => {
  pendingCamBlob = null;
  startCamera();
});

document.getElementById('btn-cam-use').addEventListener('click', () => {
  if (!pendingCamBlob) return;
  const file = new File([pendingCamBlob], `nota-kamera-${Date.now()}.jpg`, {
    type: 'image/jpeg',
  });
  
  if (cameraContext === 'update-bukti') {
    uploadBuktiCameraFile = file;
    camModal.classList.add('hidden');
    stopCameraStream();
    document.getElementById('upload-bukti-modal').classList.remove('hidden');
    showFeedback('upload-bukti-msg', 'Foto siap diunggah. Klik Simpan Bukti.');
    cameraContext = null;
  } else {
    buktiInput.value = '';
    capturedCameraFile = file;
    setPreviewFile(file, 'Foto kamera 1/4 A4 · Siap disimpan');
    camModal.classList.add('hidden');
    stopCameraStream();
  }
});

document.getElementById('btn-cam-native-fallback').addEventListener('click', () => {
  camModal.classList.add('hidden');
  stopCameraStream();
  cameraFallbackInput.click();
});

const closeCameraModal = () => {
  stopCameraStream();
  camModal.classList.add('hidden');
};
document.getElementById('cam-close').addEventListener('click', closeCameraModal);
camModal.addEventListener('click', (e) => {
  if (e.target.id === 'camera-modal') closeCameraModal();
});

document.getElementById('exp-form').addEventListener('submit', async (e) => {
  e.preventDefault();
  const form = e.target;
  const posSelect = document.getElementById('exp-pos-select').value;
  const posCustom = document.getElementById('exp-pos-custom').value.trim();
  const posItem = posSelect === '__custom__' ? posCustom : posSelect;
  const nominalVal = parseNominal(form.nominal.value);

  if (!Number.isFinite(nominalVal) || nominalVal <= 0) {
    showFeedback('exp-msg', 'Nominal harus lebih dari 0.', true);
    return;
  }

  const fd = new FormData();
  fd.append('type', 'pengeluaran');
  fd.append('category_id', form.category_id.value);
  fd.append('pos_item', posItem);
  fd.append('unit_jenjang', form.unit_jenjang.value);
  fd.append('tanggal', form.tanggal.value);
  fd.append('nominal', String(nominalVal));
  fd.append('metode', form.metode.value);
  fd.append('keterangan', form.keterangan.value);
  const fileToUpload = capturedCameraFile || buktiInput.files?.[0];
  if (fileToUpload) {
    fd.append('bukti', fileToUpload);
  }

  try {
    await api('/api/transactions', { method: 'POST', body: fd });
    form.nominal.value = '';
    form.keterangan.value = '';
    clearBuktiPreview();
    showFeedback('exp-msg', 'Pengeluaran dan bukti tersimpan.');
    await refreshAll();
  } catch (err) {
    showFeedback('exp-msg', err.message, true);
  }
});

// --- CETAK & EKSPOR PDF BUKTI PEMBELIAN (4 PER HALAMAN A4 / F4) ---
function getPrintFilterRange() {
  const start = document.getElementById('print-start').value;
  const end = document.getElementById('print-end').value;
  const paper = document.getElementById('print-paper').value;
  if (!start || !end) {
    throw new Error('Pilih tanggal awal dan tanggal akhir terlebih dahulu.');
  }
  if (start > end) {
    throw new Error('Tanggal awal tidak boleh melebihi tanggal akhir.');
  }
  return { start, end, paper };
}

document.getElementById('btn-print-receipts').addEventListener('click', async () => {
  try {
    const { start, end, paper } = getPrintFilterRange();
    const { transactions } = await api(
      `/api/transactions?type=pengeluaran&start_date=${encodeURIComponent(start)}&end_date=${encodeURIComponent(end)}`
    );
    const items = transactions.filter((t) => t.bukti_path).reverse();
    if (items.length === 0) {
      showFeedback('print-msg', 'Tidak ada bukti pembelian pada rentang tanggal tersebut.', true);
      return;
    }

    const pageSizeCss = paper === 'F4' ? '215mm 330mm' : '210mm 297mm';
    const pageHeightCss = paper === 'F4' ? '310mm' : '277mm';
    document.getElementById('print-page-size').textContent = `@page { size: ${pageSizeCss}; margin: 10mm; }`;

    const pagesHtml = [];
    const totalPages = Math.ceil(items.length / 4);
    for (let i = 0; i < items.length; i += 4) {
      const slice = items.slice(i, i + 4);
      const pageNum = Math.floor(i / 4) + 1;
      pagesHtml.push(`
        <div class="print-page" style="height: ${pageHeightCss};">
          <div style="border-bottom: 2px solid #eab308; padding-bottom: 6px; margin-bottom: 8px; display: flex; justify-content: space-between; align-items: baseline;">
            <strong style="font-size: 13px; color: #0d1538;">Bukti Pembelian & Transfer · Sekolah Islam Mumtaz</strong>
            <span style="font-size: 10px; color: #475569;">Periode ${escapeHtml(fmtDateId(start))} s.d. ${escapeHtml(fmtDateId(end))} · ${escapeHtml(paper)} · Hal ${pageNum}/${totalPages}</span>
          </div>
          <div class="print-grid">
            ${slice
              .map(
                (t) => `
              <div class="print-card">
                <div style="font-size: 10px; font-weight: 700; color: #0d1538;">${escapeHtml(fmtDateId(t.tanggal))} · ${escapeHtml(t.sheet_name)}</div>
                <div style="font-size: 10px; color: #1e293b;">${escapeHtml(t.pos_item)}</div>
                <div style="font-size: 11px; font-weight: 700; color: #b91c1c;">${fmtRp(t.nominal)}</div>
                <div style="font-size: 9px; color: #64748b; white-space: nowrap; overflow: hidden; text-overflow: ellipsis;">${escapeHtml(t.keterangan || '-')}</div>
                <img src="${escapeHtml(t.bukti_path)}" alt="Bukti ${escapeHtml(t.pos_item)}" />
              </div>
            `
              )
              .join('')}
          </div>
        </div>
      `);
    }

    const printArea = document.getElementById('print-area');
    printArea.innerHTML = pagesHtml.join('');

    const imgs = Array.from(printArea.querySelectorAll('img'));
    await Promise.all(
      imgs.map(
        (img) =>
          new Promise((resolve) => {
            if (img.complete) return resolve();
            img.onload = resolve;
            img.onerror = resolve;
          })
      )
    );
    window.print();
  } catch (err) {
    showFeedback('print-msg', err.message, true);
  }
});

document.getElementById('btn-export-pdf').addEventListener('click', async () => {
  try {
    const { start, end, paper } = getPrintFilterRange();
    const url = `/api/transactions/export-pdf?start_date=${encodeURIComponent(start)}&end_date=${encodeURIComponent(end)}&paper=${encodeURIComponent(paper)}`;
    const res = await fetch(url);
    if (!res.ok) {
      const data = await res.json().catch(() => ({}));
      throw new Error(data.error || 'Gagal mengekspor PDF.');
    }
    const blob = await res.blob();
    const blobUrl = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = blobUrl;
    a.download = `bukti-pembelian-${start}-sd-${end}-${paper}.pdf`;
    document.body.appendChild(a);
    a.click();
    a.remove();
    URL.revokeObjectURL(blobUrl);
    showFeedback('print-msg', `PDF ukuran ${paper} berhasil diunduh.`);
  } catch (err) {
    showFeedback('print-msg', err.message, true);
  }
});

document.getElementById('inc-search').addEventListener('input', renderTransactions);
document.getElementById('exp-search').addEventListener('input', renderTransactions);
document.getElementById('exp-filter-month').addEventListener('change', renderTransactions);
document.getElementById('exp-filter-year').addEventListener('change', renderTransactions);

// Set default bulan/tahun saat ini
const now = new Date();
document.getElementById('exp-filter-month').value = now.getMonth() + 1;
document.getElementById('exp-filter-year').value = now.getFullYear();

document.addEventListener('click', async (e) => {
  const delBtn = e.target.closest('[data-delete-id]');
  if (delBtn) {
    const id = delBtn.dataset.deleteId;
    const label = delBtn.dataset.deleteLabel || 'transaksi ini';
    if (!confirm(`Hapus "${label}"? Data yang dihapus tidak bisa dikembalikan.`)) return;
    try {
      await api(`/api/transactions/${id}`, { method: 'DELETE' });
      await refreshAll();
    } catch (err) {
      alert(err.message);
    }
    return;
  }

  const zoomBtn = e.target.closest('[data-zoom-src]');
  if (zoomBtn) {
    document.getElementById('img-modal-src').src = zoomBtn.dataset.zoomSrc;
    document.getElementById('img-modal-title').textContent = `Bukti: ${zoomBtn.dataset.zoomTitle}`;
    document.getElementById('img-modal').classList.remove('hidden');
  }

  const uploadBuktiBtn = e.target.closest('[data-upload-bukti-id]');
  if (uploadBuktiBtn) {
    const txId = uploadBuktiBtn.dataset.uploadBuktiId;
    const label = uploadBuktiBtn.dataset.uploadBuktiLabel;
    document.getElementById('upload-bukti-modal-title').textContent = uploadBuktiBtn.textContent === 'Ganti' ? 'Ganti Bukti' : 'Upload Bukti';
    document.getElementById('upload-bukti-label').textContent = `Transaksi: ${label}`;
    document.getElementById('upload-bukti-modal').dataset.txId = txId;
    document.getElementById('upload-bukti-file').value = '';
    document.getElementById('upload-bukti-msg').classList.add('hidden');
    document.getElementById('upload-bukti-modal').classList.remove('hidden');
  }
});

document.getElementById('img-modal-close').addEventListener('click', () => {
  document.getElementById('img-modal').classList.add('hidden');
  document.getElementById('img-modal-src').src = '';
});

document.getElementById('img-modal').addEventListener('click', (e) => {
  if (e.target.id === 'img-modal') {
    document.getElementById('img-modal').classList.add('hidden');
    document.getElementById('img-modal-src').src = '';
  }
});

// Modal upload bukti
let uploadBuktiCameraFile = null;
let cameraContext = null; // 'new-transaction' atau 'update-bukti'

const closeUploadBuktiModal = () => {
  document.getElementById('upload-bukti-modal').classList.add('hidden');
  document.getElementById('upload-bukti-file').value = '';
  uploadBuktiCameraFile = null;
  document.getElementById('upload-bukti-msg').classList.add('hidden');
};

document.getElementById('upload-bukti-modal-close').addEventListener('click', closeUploadBuktiModal);

document.getElementById('upload-bukti-modal').addEventListener('click', (e) => {
  if (e.target.id === 'upload-bukti-modal') closeUploadBuktiModal();
});

document.getElementById('upload-bukti-camera-btn').addEventListener('click', () => {
  cameraContext = 'update-bukti';
  closeUploadBuktiModal();
  pendingCamBlob = null;
  showCamStep('permission');
  camModal.classList.remove('hidden');
});

document.getElementById('upload-bukti-submit-btn').addEventListener('click', async () => {
  const txId = document.getElementById('upload-bukti-modal').dataset.txId;
  const fileInput = document.getElementById('upload-bukti-file');
  const file = uploadBuktiCameraFile || fileInput.files?.[0];

  if (!file) {
    showFeedback('upload-bukti-msg', 'Pilih berkas bukti atau ambil foto.', true);
    return;
  }

  const fd = new FormData();
  fd.append('bukti', file);

  try {
    await api(`/api/transactions/${txId}/bukti`, { method: 'PATCH', body: fd });
    closeUploadBuktiModal();
    await refreshAll();
    showFeedback('exp-msg', 'Bukti transaksi berhasil disimpan.');
  } catch (err) {
    showFeedback('upload-bukti-msg', err.message, true);
  }
});

checkSession();
