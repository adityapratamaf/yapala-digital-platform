/**
 * Logika Laporan & Dashboard (api-contract.md §5.6; module-logistik.md §8.0, D-115 s.d. D-125).
 * Read-only: semua angka dihitung dari db yang sama dengan menu lain. Baris tabel memakai handler
 * export menu terkait agar bentuknya identik dengan kontrak §5.3–§5.5.
 *
 * Ikut di-bundle ke backend GAS (Server.js) → bebas API browser/Node.
 */
import { ERROR_CODES, fail, ok } from '../../core/response.js';
import { isValidDate } from '../../services/logistik/perawatan.validation.js';

const BUCKETS = ['AVAILABLE', 'IN_USE', 'BORROWED', 'MAINTENANCE', 'QUARANTINE'];
const LEDGER_TYPES = ['INITIAL_STOCK', 'STOCK_IN', 'LOSS', 'DISPOSAL', 'OPNAME_ADJUSTMENT', 'FOUND'];
export const MAX_MONTHS = 24;

const pad = (n) => String(n).padStart(2, '0');
const emptyStock = () => Object.fromEntries(BUCKETS.map((k) => [k, 0]));
const withTotal = (q) => ({ ...q, total: BUCKETS.reduce((s, k) => s + q[k], 0) });

/** Daftar bulan "YYYY-MM" dari date_from s.d. date_to. */
export function monthsBetween(from, to) {
  const out = [];
  let [y, m] = from.slice(0, 7).split('-').map(Number);
  const [ey, em] = to.slice(0, 7).split('-').map(Number);
  while (y < ey || (y === ey && m <= em)) {
    out.push(`${y}-${pad(m)}`);
    m += 1;
    if (m > 12) {
      m = 1;
      y += 1;
    }
  }
  return out;
}

const monthEnd = (ym) => {
  const [y, m] = ym.split('-').map(Number);
  return `${ym}-${pad(new Date(y, m, 0).getDate())}`;
};

/**
 * @param deps { db, find, pickLocation, pickNamed, nowIso, handlers } – handlers = seluruh handler store (untuk export baris).
 */
export function createReportHandlers({ db, find, pickNamed, nowIso, handlers }) {
  const today = () => nowIso().slice(0, 10);
  const equipmentOf = (v) => find(db.equipment, v.equipment_id);
  const categoryOf = (variantId) => {
    const v = find(db.variants, variantId);
    return v ? equipmentOf(v).category_id : null;
  };

  /* ---------- validasi & filter ---------- */

  function checkFilter(p = {}) {
    const errors = [];
    if (!isValidDate(p.date_from)) errors.push({ field: 'date_from', message: 'Tanggal mulai tidak valid.' });
    if (!isValidDate(p.date_to)) errors.push({ field: 'date_to', message: 'Tanggal selesai tidak valid.' });
    if (!errors.length && p.date_to < p.date_from) errors.push({ field: 'date_to', message: 'Tanggal selesai tidak boleh sebelum tanggal mulai.' });
    if (!errors.length && monthsBetween(p.date_from, p.date_to).length > MAX_MONTHS) errors.push({ field: 'date_to', message: `Rentang laporan maksimal ${MAX_MONTHS} bulan.` });
    return errors.length ? fail(ERROR_CODES.VALIDATION_ERROR, 'Periode laporan tidak valid.', errors) : null;
  }

  const variantMatches = (variantId, { category_id: cat } = {}) => !cat || categoryOf(variantId) === cat;

  /** Lokasi line: Non-Serialized = location_id; Serialized = lokasi unit. */
  const lineLocations = (l) => ((l.unit_ids ?? []).length ? l.unit_ids.map((id) => find(db.units, id)?.location_id).filter(Boolean) : [l.location_id]);
  const lineMatches = (l, f) => variantMatches(l.variant_id, f) && (!f.location_id || lineLocations(l).includes(f.location_id));

  /** D-125 #3: id entitas yang memuat ≥ 1 barang sesuai lokasi/kategori. null = tanpa filter. */
  function idsWithLines(lines, key, f) {
    if (!f.location_id && !f.category_id) return null;
    return new Set(lines.filter((l) => lineMatches(l, f)).map((l) => l[key]));
  }

  /* ---------- stok ---------- */

  /** Stok varian saat ini (opsional per lokasi). Unit LOST/DISPOSED tidak dihitung. */
  function stockOf(variant, locationId) {
    const q = emptyStock();
    if (equipmentOf(variant).tracking_type === 'SERIALIZED') {
      db.units.filter((u) => u.variant_id === variant.id && BUCKETS.includes(u.availability) && (!locationId || u.location_id === locationId)).forEach((u) => (q[u.availability] += 1));
    } else {
      db.balances.filter((b) => b.variant_id === variant.id && (!locationId || b.location_id === locationId)).forEach((b) => BUCKETS.forEach((k) => (q[k] += b.quantities[k] ?? 0)));
    }
    return withTotal(q);
  }

  function stockTotals(variants, locationId) {
    const q = emptyStock();
    variants.forEach((v) => {
      const s = stockOf(v, locationId);
      BUCKETS.forEach((k) => (q[k] += s[k]));
    });
    return withTotal(q);
  }

  /** Tren total stok akhir bulan dari ledger (kontrak §5.6). Semua varian (aktif & nonaktif). */
  function trend(months, f = {}) {
    const entries = [];
    db.stockTransactions
      .filter((t) => LEDGER_TYPES.includes(t.type) && variantMatches(t.variant_id, f))
      .forEach((t) => (t.lines ?? []).forEach((l) => (!f.location_id || l.location_id === f.location_id) && entries.push({ date: t.date, qty: Number(l.quantity) })));
    return months.map((ym) => {
      const end = monthEnd(ym);
      return entries.filter((e) => e.date <= end).reduce((s, e) => s + e.qty, 0);
    });
  }

  const cardsOf = (s) => ({ total: s.total, available: s.AVAILABLE, out: s.BORROWED + s.IN_USE, maintenance_quarantine: s.MAINTENANCE + s.QUARANTINE });

  const monthIndex = (months, date) => months.indexOf(String(date ?? '').slice(0, 7));

  /* ---------- aktivitas terbaru (D-125 #8) ---------- */

  function recentActivity(limit = 10) {
    const items = [
      ...db.transactionHistory.map((h) => {
        const t = find(db.transactions, h.transaction_id);
        return t && { module: 'TRANSACTION', ref: { id: t.id, number: t.transaction_number }, action: h.action, summary: h.summary, at: h.at, by: h.by };
      }),
      ...db.maintenanceHistory.map((h) => {
        const m = find(db.maintenances, h.maintenance_id);
        return m && { module: 'MAINTENANCE', ref: { id: m.id, number: m.maintenance_number }, action: h.action, summary: h.summary, at: h.at, by: h.by };
      }),
      ...db.stockOpnameHistory.map((h) => {
        const o = find(db.stockOpnames, h.opname_id);
        return o && { module: 'OPNAME', ref: { id: o.id, number: o.opname_number }, action: h.action, summary: h.summary, at: h.at, by: h.by };
      }),
      ...db.changeLogs.map((c) => {
        const v = find(db.variants, c.entity_id);
        return v && { module: 'INVENTORY', ref: { id: v.id, number: v.variant_code }, action: c.action, summary: c.summary, at: c.changed_at, by: c.changed_by };
      }),
    ].filter(Boolean);
    return items.sort((a, b) => b.at.localeCompare(a.at)).slice(0, limit);
  }

  const daysBetween = (a, b) => Math.round((new Date(`${b}T00:00:00`) - new Date(`${a}T00:00:00`)) / 86400000);

  /* ---------- handlers ---------- */

  const out = {
    /** D-130: waktu perubahan data terakhir dari menu mana pun (kartu "Terakhir Pembaharuan" di sidebar). */
    'system.last_updated': () => {
      const times = [
        ...db.stockTransactions.map((t) => t.created_at),
        ...db.changeLogs.map((c) => c.changed_at),
        ...db.transactionHistory.map((h) => h.at),
        ...db.maintenanceHistory.map((h) => h.at),
        ...db.stockOpnameHistory.map((h) => h.at),
      ].filter(Boolean);
      return ok({ last_updated_at: times.length ? times.reduce((a, b) => (b > a ? b : a)) : null });
    },

    /**
     * AI Insight (D-127, D-129): ringkasan hari ini hasil job harian GAS. Hanya membaca – tidak memanggil AI.
     * Tidak ada / gagal → available false (kartu nonaktif, fallback yang diminta pengguna).
     */
    'report.insight': () => {
      const todays = (db.aiInsights ?? []).filter((r) => r.generated_date === today()).sort((a, b) => String(b.generated_at).localeCompare(String(a.generated_at)));
      const latest = todays[0];
      if (!latest) return ok({ available: false, reason: 'NOT_GENERATED' });
      if (latest.status !== 'OK' || !latest.sections) return ok({ available: false, reason: 'FAILED' });
      return ok({ available: true, generated_at: latest.generated_at, period: { date_from: latest.period_from, date_to: latest.period_to }, sections: latest.sections });
    },

    'dashboard.summary': (p = {}) => {
      const invalid = checkFilter(p);
      if (invalid) return invalid;
      const months = monthsBetween(p.date_from, p.date_to);
      const active = db.variants.filter((v) => v.is_active);
      const activeStock = stockTotals(active);
      const allStock = stockTotals(db.variants);
      const tx = handlers['transaction.export']({ filters: { status: ['OVERDUE'] }, sort_by: 'due_date', sort_order: 'asc' }).data;
      const mnt = handlers['maintenance.export']({ filters: { status: ['NEEDS_ACTION'] } }).data;
      const so = handlers['stock_opname.export']({ filters: { status: ['COUNTING', 'REVIEW'] } }).data;
      return ok({
        cards: cardsOf(activeStock),
        stock_status: activeStock,
        trend: { months, total: trend(months) },
        trend_footer: { total: allStock.total, active_stock: activeStock.total, in_maintenance: allStock.MAINTENANCE },
        attention: {
          overdue_transactions: { count: tx.length, items: tx.slice(0, 5).map((r) => ({ id: r.id, transaction_number: r.transaction_number, borrower_name: r.borrower_name, due_date: r.due_date, days_overdue: daysBetween(r.due_date, today()) })) },
          maintenance_needs_action: { count: mnt.length, items: mnt.slice(0, 5).map((r) => ({ id: r.id, maintenance_number: r.maintenance_number, name: r.name, needs_action_reasons: r.needs_action_reasons })) },
          running_opnames: { count: so.length, items: so.slice(0, 5).map((r) => ({ id: r.id, opname_number: r.opname_number, name: r.name, status: r.status })) },
        },
        recent_activity: recentActivity(10),
      });
    },

    'report.inventory': (p = {}) => {
      const invalid = checkFilter(p);
      if (invalid) return invalid;
      const months = monthsBetween(p.date_from, p.date_to);
      const variants = db.variants.filter((v) => variantMatches(v.id, p));
      const rows = variants
        .map((v) => {
          const e = equipmentOf(v);
          return { id: v.id, variant_code: v.variant_code, name: e.name, category: pickNamed(db.categories, e.category_id), tracking_type: e.tracking_type, is_active: v.is_active, stock: stockOf(v, p.location_id) };
        })
        .filter((r) => !p.location_id || r.stock.total > 0)
        .sort((a, b) => a.variant_code.localeCompare(b.variant_code));
      const activeRows = rows.filter((r) => r.is_active);
      const status = withTotal(Object.fromEntries(BUCKETS.map((k) => [k, activeRows.reduce((s, r) => s + r.stock[k], 0)])));
      const byCat = new Map();
      activeRows.forEach((r) => {
        const key = r.category?.id ?? '-';
        const cur = byCat.get(key) ?? { category: r.category ?? { id: '-', name: 'Tanpa kategori' }, total: 0 };
        cur.total += r.stock.total;
        byCat.set(key, cur);
      });
      return ok({
        months,
        summary: { variant_count: activeRows.length, ...cardsOf(status) },
        trend: { total: trend(months, p) },
        by_status: status,
        by_category: [...byCat.values()].filter((c) => c.total > 0).sort((a, b) => b.total - a.total || a.category.name.localeCompare(b.category.name)),
        rows,
      });
    },

    'report.transactions': (p = {}) => {
      const invalid = checkFilter(p);
      if (invalid) return invalid;
      const months = monthsBetween(p.date_from, p.date_to);
      const ids = idsWithLines(db.transactionLines, 'transaction_id', p);
      const rows = handlers['transaction.export']({ filters: { date_from: p.date_from, date_to: p.date_to } }).data.filter((r) => !ids || ids.has(r.id));
      const per = { loan: months.map(() => 0), usage: months.map(() => 0) };
      rows.forEach((r) => {
        const i = monthIndex(months, r.transaction_date);
        if (i >= 0) per[r.type === 'LOAN' ? 'loan' : 'usage'][i] += 1;
      });
      const live = rows.filter((r) => r.status !== 'CANCELLED');
      const liveIds = new Set(live.map((r) => r.id));
      const topMap = new Map();
      db.transactionLines
        .filter((l) => liveIds.has(l.transaction_id) && lineMatches(l, p))
        .forEach((l) => topMap.set(l.variant_id, (topMap.get(l.variant_id) ?? 0) + Number(l.quantity)));
      const top_items = [...topMap.entries()]
        .map(([id, quantity]) => {
          const v = find(db.variants, id);
          return { variant: { id, variant_code: v.variant_code, name: equipmentOf(v).name }, quantity };
        })
        .sort((a, b) => b.quantity - a.quantity || a.variant.variant_code.localeCompare(b.variant.variant_code))
        .slice(0, 5);
      const count = (fn) => rows.filter(fn).length;
      const overdue = count((r) => r.is_overdue);
      return ok({
        months,
        summary: {
          total: rows.length,
          loan: count((r) => r.type === 'LOAN'),
          usage: count((r) => r.type !== 'LOAN'),
          ongoing: count((r) => r.status === 'ONGOING'),
          overdue,
          completed: count((r) => r.status === 'COMPLETED'),
          cancelled: count((r) => r.status === 'CANCELLED'),
          units_out: live.reduce((s, r) => s + r.unit_count, 0),
        },
        per_month: per,
        by_status: { ongoing: count((r) => r.status === 'ONGOING' && !r.is_overdue), overdue, completed: count((r) => r.status === 'COMPLETED'), cancelled: count((r) => r.status === 'CANCELLED') },
        top_items,
        rows,
      });
    },

    'report.stock_opname': (p = {}) => {
      const invalid = checkFilter(p);
      if (invalid) return invalid;
      const months = monthsBetween(p.date_from, p.date_to);
      const ids = idsWithLines(db.stockOpnameLines.map((l) => ({ ...l, unit_ids: [] })), 'opname_id', p);
      const rows = handlers['stock_opname.export']({ filters: { date_from: p.date_from, date_to: p.date_to }, sort_by: 'period_start', sort_order: 'asc' }).data.filter((r) => !ids || ids.has(r.id));
      const count = (s) => rows.filter((r) => r.status === s).length;
      const per_opname = rows
        .filter((r) => r.started_date)
        .map((r) => {
          const lines = handlers['stock_opname.get']({ id: r.id }).data.lines;
          const n = (s) => lines.filter((l) => l.state === s).length;
          return { id: r.id, opname_number: r.opname_number, match: n('MATCH'), short: n('SHORT'), over: n('OVER'), adjusted: n('ADJUSTED') };
        });
      return ok({
        months,
        summary: {
          total: rows.length,
          completed: count('COMPLETED'),
          running: count('COUNTING') + count('REVIEW'),
          draft: count('DRAFT'),
          cancelled: count('CANCELLED'),
          short_units: rows.reduce((s, r) => s + (r.counts.short ?? 0), 0),
          over_units: rows.reduce((s, r) => s + (r.counts.over ?? 0), 0),
          adjusted_units: rows.reduce((s, r) => s + (r.counts.adjusted ?? 0), 0),
        },
        per_opname,
        by_status: { draft: count('DRAFT'), counting: count('COUNTING'), review: count('REVIEW'), completed: count('COMPLETED'), cancelled: count('CANCELLED') },
        rows: [...rows].reverse(),
      });
    },

    'report.maintenance': (p = {}) => {
      const invalid = checkFilter(p);
      if (invalid) return invalid;
      const months = monthsBetween(p.date_from, p.date_to);
      const filters = { date_from: p.date_from, date_to: p.date_to };
      if (p.location_id) filters.location_id = p.location_id;
      if (p.category_id) filters.category_id = p.category_id;
      const rows = handlers['maintenance.export']({ filters }).data;
      const per = { count: months.map(() => 0), cost: months.map(() => 0) };
      rows.forEach((r) => {
        const i = monthIndex(months, r.scheduled_date);
        if (i < 0) return;
        per.count[i] += 1;
        if (r.status !== 'CANCELLED') per.cost[i] += Number(r.cost ?? 0);
      });
      const byResult = { fit: 0, needs_repair: 0, unfit: 0, disposed: 0 };
      rows.filter((r) => r.result_counts).forEach((r) => Object.keys(byResult).forEach((k) => (byResult[k] += r.result_counts[k] ?? 0)));
      const count = (s) => rows.filter((r) => r.status === s).length;
      return ok({
        months,
        summary: {
          total: rows.length,
          completed: count('COMPLETED'),
          in_progress: count('IN_PROGRESS'),
          scheduled: count('SCHEDULED'),
          cancelled: count('CANCELLED'),
          needs_action: rows.filter((r) => r.needs_action).length,
          cost_total: rows.filter((r) => r.status !== 'CANCELLED').reduce((s, r) => s + Number(r.cost ?? 0), 0),
        },
        per_month: per,
        by_result: byResult,
        rows,
      });
    },
  };

  return { handlers: out };
}
