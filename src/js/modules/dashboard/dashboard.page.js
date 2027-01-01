/**
 * Dashboard ringkasan operasional Logistik (PRD §7.1; module-logistik.md §8.0, D-116, D-125).
 * Belum ada mockup; chart "Statistik Peralatan" mengikuti contoh dari pengguna.
 * Route: #/dashboard?period=12m
 */
import { escapeHtml, on, qs } from '../../core/dom.js';
import { icon } from '../../core/icons.js';
import { formatDate, formatDateTime, formatNumber } from '../../core/utils.js';
import { button } from '../../components/button.js';
import { card, CARD_CLASS, statCard } from '../../components/card.js';
import { CHART_COLORS, donutChart, initChartTooltips, lineChart } from '../../components/chart.js';
import { select } from '../../components/form.js';
import { pageHeader } from '../../components/page-header.js';
import { errorState } from '../../components/states.js';
import { reportService } from '../../services/logistik/report.service.js';
import { DASHBOARD_PERIODS, PERIOD_LABEL, periodRange } from '../logistik/laporan/report-period.js';
import { REASON_LABEL } from '../logistik/perawatan/perawatan-ui.js';
import { STATUS_LABEL as SO_STATUS_LABEL } from '../logistik/stock-opname/stock-opname-ui.js';

const HREF = {
  INVENTORY: (id) => `#/logistik/inventaris/detail?id=${encodeURIComponent(id)}`,
  TRANSACTION: (id) => `#/logistik/transaksi/detail?id=${encodeURIComponent(id)}`,
  MAINTENANCE: (id) => `#/logistik/perawatan/detail?id=${encodeURIComponent(id)}`,
  OPNAME: (id) => `#/logistik/stock-opname/detail?id=${encodeURIComponent(id)}`,
};
const MODULE_LABEL = { INVENTORY: 'Inventaris', TRANSACTION: 'Transaksi', MAINTENANCE: 'Perawatan', OPNAME: 'Stock Opname' };
const MODULE_ICON = { INVENTORY: 'package', TRANSACTION: 'arrow-left-right', MAINTENANCE: 'wrench', OPNAME: 'clipboard-check' };

const readPeriod = (q) => (DASHBOARD_PERIODS.includes(q.period) ? q.period : '6m');

function skeleton(h) {
  return `<div class="${CARD_CLASS} ${h} animate-pulse"></div>`;
}

function cards(c) {
  return [
    statCard({ label: 'Total Stok', value: formatNumber(c.total), icon: 'package', tone: 'primary', note: 'Varian aktif' }),
    statCard({ label: 'Tersedia', value: formatNumber(c.available), icon: 'circle-check', tone: 'success' }),
    statCard({ label: 'Sedang Keluar', value: formatNumber(c.out), icon: 'arrow-left-right', tone: 'warning', note: 'Dipinjam + digunakan' }),
    statCard({ label: 'Perawatan + Karantina', value: formatNumber(c.maintenance_quarantine), icon: 'wrench', tone: 'danger' }),
  ].join('');
}

function statisticCard(d, period) {
  const footer = [
    ['package', 'Total Peralatan', d.trend_footer.total],
    ['layers', 'Peralatan Aktif', d.trend_footer.active_stock],
    ['wrench', 'Dalam Perawatan', d.trend_footer.in_maintenance],
  ];
  return `<section class="${CARD_CLASS} min-w-0 p-4 sm:p-5" data-statistic>
    <div class="mb-3 flex flex-wrap items-center justify-between gap-3">
      <h2 class="flex items-center gap-2.5 text-base font-semibold text-slate-900"><span class="text-primary-500">${icon('chart-column', { size: 'md' })}</span>Statistik Peralatan</h2>
      <div class="w-44">${select({ id: 'dash-period', size: 'sm', value: period, options: DASHBOARD_PERIODS.map((p) => ({ value: p, label: PERIOD_LABEL[p] })), attributes: { 'aria-label': 'Periode statistik' } })}</div>
    </div>
    ${lineChart({ months: d.trend.months, series: [{ name: 'Total stok', values: d.trend.total, color: CHART_COLORS.primary }], label: 'Tren total stok per bulan' })}
    <div class="mt-4 grid grid-cols-1 gap-3 border-t border-slate-100 pt-4 sm:grid-cols-3 sm:divide-x sm:divide-slate-100">
      ${footer
        .map(
          ([ic, label, value]) => `<div class="flex items-center gap-3 sm:justify-center"><span class="text-primary-500">${icon(ic, { size: 'lg' })}</span><div><p class="text-xl font-bold text-slate-900">${formatNumber(value)}</p><p class="text-xs text-slate-500">${escapeHtml(label)}</p></div></div>`,
        )
        .join('')}
    </div>
  </section>`;
}

function statusDonut(s) {
  return card({
    title: 'Status Stok',
    icon: 'layers',
    body: donutChart({
      label: 'Komposisi status stok',
      segments: [
        { label: 'Tersedia', value: s.AVAILABLE, color: CHART_COLORS.brand },
        { label: 'Dipinjam', value: s.BORROWED, color: CHART_COLORS.amber },
        { label: 'Digunakan', value: s.IN_USE, color: CHART_COLORS.sky },
        { label: 'Perawatan', value: s.MAINTENANCE, color: CHART_COLORS.red },
        { label: 'Karantina', value: s.QUARANTINE, color: CHART_COLORS.slate },
      ],
    }),
  });
}

function attentionCard(a) {
  const group = (title, iconName, tone, block, render, moreHref) => {
    if (!block.count) return '';
    return `<div class="rounded-lg border border-slate-200 p-3">
      <p class="mb-2 flex items-center justify-between gap-2 text-sm font-semibold text-slate-900"><span class="flex items-center gap-2 ${tone}">${icon(iconName, { size: 'sm' })}${escapeHtml(title)}</span><a href="${moreHref}" class="text-xs font-medium text-primary-600 hover:underline">${formatNumber(block.count)} · Lihat</a></p>
      <ul class="space-y-1.5 text-sm">${block.items.map(render).join('')}</ul>
    </div>`;
  };
  const body = [
    group('Transaksi terlambat', 'calendar-clock', 'text-red-600', a.overdue_transactions, (t) => `<li class="flex justify-between gap-2"><a class="min-w-0 truncate font-medium text-slate-800 hover:text-primary-600" href="${HREF.TRANSACTION(t.id)}">${escapeHtml(t.transaction_number)} · ${escapeHtml(t.borrower_name)}</a><span class="shrink-0 text-xs text-red-600">${formatNumber(t.days_overdue)} hari</span></li>`, '#/logistik/transaksi?status=OVERDUE'),
    group('Perawatan perlu tindakan', 'triangle-alert', 'text-amber-600', a.maintenance_needs_action, (m) => `<li><a class="font-medium text-slate-800 hover:text-primary-600" href="${HREF.MAINTENANCE(m.id)}">${escapeHtml(m.maintenance_number)} · ${escapeHtml(m.name)}</a><p class="text-xs text-slate-500">${escapeHtml(m.needs_action_reasons.map((k) => REASON_LABEL[k]).join('; '))}</p></li>`, '#/logistik/perawatan?status=NEEDS_ACTION'),
    group('Stock opname berjalan', 'clipboard-check', 'text-sky-700', a.running_opnames, (o) => `<li class="flex justify-between gap-2"><a class="min-w-0 truncate font-medium text-slate-800 hover:text-primary-600" href="${HREF.OPNAME(o.id)}">${escapeHtml(o.opname_number)} · ${escapeHtml(o.name)}</a><span class="shrink-0 text-xs text-slate-500">${escapeHtml(SO_STATUS_LABEL[o.status])}</span></li>`, '#/logistik/stock-opname?status=COUNTING&status=REVIEW'),
  ].join('');
  return card({ title: 'Perlu Perhatian', icon: 'triangle-alert', body: `<div class="space-y-3" data-attention>${body || `<p class="flex items-center gap-2 text-sm text-emerald-700">${icon('circle-check', { size: 'sm' })}Tidak ada yang perlu ditindaklanjuti.</p>`}</div>` });
}

function activityCard(items) {
  return card({
    title: 'Aktivitas Terbaru',
    icon: 'history',
    body: items.length
      ? `<ul class="divide-y divide-slate-100" data-activity>${items
          .map(
            (a) => `<li class="flex gap-3 py-2.5">
              <span class="mt-0.5 flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-slate-100 text-slate-600">${icon(MODULE_ICON[a.module], { size: 'sm' })}</span>
              <div class="min-w-0 flex-1">
                <p class="text-sm"><a href="${HREF[a.module](a.ref.id)}" class="font-semibold text-slate-900 hover:text-primary-600">${escapeHtml(a.ref.number)}</a> <span class="text-xs text-slate-500">· ${escapeHtml(MODULE_LABEL[a.module])}</span></p>
                <p class="line-clamp-2 text-sm text-slate-600">${escapeHtml(a.summary)}</p>
                <p class="text-xs text-slate-400">${escapeHtml(formatDateTime(a.at))} · ${escapeHtml(a.by)}</p>
              </div>
            </li>`,
          )
          .join('')}</ul>`
      : '<p class="text-sm text-slate-500">Belum ada aktivitas.</p>',
  });
}

function createController(root, initialCtx) {
  let ctx = initialCtx;
  let reqId = 0;
  const el = (s) => qs(s, root);

  async function load() {
    const id = ++reqId;
    const period = readPeriod(ctx.query);
    const res = await reportService.dashboard(periodRange(period));
    if (id !== reqId) return;
    if (!res.success) {
      el('[data-dash-body]').innerHTML = `<div class="${CARD_CLASS}">${errorState({ message: res.message, retryAction: 'retry' })}</div>`;
      return;
    }
    const d = res.data;
    el('[data-dash-body]').innerHTML = `
      <div class="mb-5 grid grid-cols-2 gap-3 xl:grid-cols-4" data-stats>${cards(d.cards)}</div>
      <div class="grid gap-4 xl:grid-cols-[minmax(0,1fr)_24rem]">
        <div class="min-w-0 space-y-4">${statisticCard(d, period)}${attentionCard(d.attention)}</div>
        <div class="min-w-0 space-y-4">${statusDonut(d.stock_status)}${activityCard(d.recent_activity)}</div>
      </div>`;
  }

  const offs = [
    on(root, 'change', '#dash-period', (e) => ctx.router.updateQuery({ period: e.target.value === '6m' ? undefined : e.target.value })),
    on(root, 'click', '[data-action="retry"]', () => load()),
  ];

  initChartTooltips();
  load();

  return {
    update(nextCtx) {
      ctx = nextCtx;
      load();
    },
    destroy() {
      offs.forEach((off) => off());
    },
  };
}

let controller = null;

export default {
  render() {
    return `${pageHeader({
      title: 'Dashboard',
      subtitle: `Ringkasan operasional Logistik YAPALA · ${formatDate(new Date().toISOString().slice(0, 10))}`,
      icon: 'house',
      actions: button({ label: 'Lihat Laporan', icon: 'chart-column', variant: 'secondary', href: '#/logistik/laporan' }),
    })}
    <div data-dash-body>
      <div class="mb-5 grid grid-cols-2 gap-3 xl:grid-cols-4">${Array.from({ length: 4 }, () => skeleton('h-[88px] sm:h-[96px]')).join('')}</div>
      <div class="grid gap-4 xl:grid-cols-[minmax(0,1fr)_24rem]">${skeleton('h-80')}${skeleton('h-80')}</div>
    </div>`;
  },
  mount(root, ctx) {
    controller = createController(root, ctx);
    return () => {
      controller?.destroy();
      controller = null;
    };
  },
  update(root, ctx) {
    controller?.update(ctx);
  },
};
