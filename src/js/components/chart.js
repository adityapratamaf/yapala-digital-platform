/**
 * Chart SVG sederhana tanpa library (D-123): garis/area, batang (berkelompok), donut, dan bar horizontal.
 * Nilai WAJIB dari service. Hover/tap elemen ber-`data-tip` menampilkan angka (D-124) lewat initChartTooltips().
 * SVG memakai viewBox tetap + width 100% sehingga ikut lebar kontainer dan ikut tercetak di PDF (D-121).
 */
import { escapeHtml } from '../core/dom.js';
import { formatNumber } from '../core/utils.js';

export const CHART_COLORS = {
  primary: '#f56a1f',
  brand: '#2f7d59',
  sky: '#0284c7',
  amber: '#d97706',
  red: '#dc2626',
  slate: '#94a3b8',
  violet: '#7c3aed',
};

const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'Mei', 'Jun', 'Jul', 'Agu', 'Sep', 'Okt', 'Nov', 'Des'];

/** "2026-10" → "Okt" (label sumbu) / "Okt 2026" (tooltip). */
export function monthLabel(ym, { withYear = false } = {}) {
  const [y, m] = String(ym).split('-').map(Number);
  return `${MONTHS[m - 1] ?? ym}${withYear ? ` ${y}` : ''}`;
}

/** Skala sumbu Y "bulat": 0 … max dengan 5 garis bantu. */
function niceMax(max) {
  if (max <= 5) return 5; // data berupa jumlah → garis bantu bilangan bulat 0–5
  const raw = max / 5;
  const pow = 10 ** Math.floor(Math.log10(raw));
  const step = [1, 2, 2.5, 5, 10].map((k) => k * pow).find((s) => s >= raw);
  return step * 5;
}

let gradSeq = 0;
const W = 640;
const H = 240;
const PAD = { top: 16, right: 16, bottom: 30, left: 44 };

function axes(labels, max, fmt) {
  const innerH = H - PAD.top - PAD.bottom;
  const innerW = W - PAD.left - PAD.right;
  const grid = [0, 1, 2, 3, 4, 5]
    .map((i) => {
      const y = PAD.top + innerH - (innerH * i) / 5;
      return `<line x1="${PAD.left}" x2="${W - PAD.right}" y1="${y}" y2="${y}" stroke="#e2e8f0" stroke-width="1"/><text x="${PAD.left - 8}" y="${y + 4}" text-anchor="end" font-size="11" fill="#64748b">${escapeHtml(fmt((max * i) / 5))}</text>`;
    })
    .join('');
  const every = labels.length > 12 ? 2 : 1;
  const step = labels.length > 1 ? innerW / (labels.length - 1) : 0;
  return { innerW, innerH, grid, every, step };
}

const shortNum = (n) => (n >= 1_000_000 ? `${formatNumber(Math.round(n / 100_000) / 10)} jt` : n >= 10_000 ? `${formatNumber(Math.round(n / 1000))} rb` : formatNumber(Math.round(n)));

function emptyBox(message) {
  return `<div class="flex h-40 items-center justify-center rounded-lg bg-slate-50 text-sm text-slate-500" data-chart-empty>${escapeHtml(message)}</div>`;
}

/**
 * Garis/area per bulan.
 * @param {{ months: string[], series: {name, values:number[], color?}[], area?: boolean, format?: (n)=>string, label: string }} o
 */
export function lineChart({ months, series, area = true, format = formatNumber, label }) {
  const all = series.flatMap((s) => s.values);
  if (!months.length) return emptyBox('Tidak ada data.');
  const max = niceMax(Math.max(0, ...all));
  const { innerH, grid, every, step } = axes(months, max, shortNum);
  const x = (i) => PAD.left + (months.length > 1 ? i * step : (W - PAD.left - PAD.right) / 2);
  const y = (v) => PAD.top + innerH - (innerH * v) / max;
  const xLabels = months.map((m, i) => (i % every === 0 ? `<text x="${x(i)}" y="${H - 8}" text-anchor="middle" font-size="11" fill="#64748b">${monthLabel(m)}</text>` : '')).join('');
  const paths = series
    .map((s, si) => {
      const color = s.color ?? CHART_COLORS.primary;
      const gid = `ydp-grad-${++gradSeq}`;
      const pts = s.values.map((v, i) => `${x(i)},${y(v)}`);
      const fill = area && si === 0 ? `<path d="M${x(0)},${y(0)} L${pts.join(' L')} L${x(s.values.length - 1)},${y(0)} Z" fill="url(#${gid})" opacity="0.9"/>` : '';
      const dots = s.values
        .map((v, i) => `<circle cx="${x(i)}" cy="${y(v)}" r="5" fill="${i === s.values.length - 1 ? '#fff' : color}" stroke="${color}" stroke-width="2.5" data-tip="${escapeHtml(`${monthLabel(months[i], { withYear: true })}${series.length > 1 ? ` · ${s.name}` : ''}: ${format(v)}`)}" tabindex="0" class="cursor-pointer outline-none"/>`)
        .join('');
      return `<defs><linearGradient id="${gid}" x1="0" x2="0" y1="0" y2="1"><stop offset="0%" stop-color="${color}" stop-opacity="0.28"/><stop offset="100%" stop-color="${color}" stop-opacity="0.02"/></linearGradient></defs>${fill}<polyline points="${pts.join(' ')}" fill="none" stroke="${color}" stroke-width="3" stroke-linejoin="round" stroke-linecap="round"/>${dots}`;
    })
    .join('');
  return `<figure class="relative" data-chart><svg viewBox="0 0 ${W} ${H}" class="block h-auto w-full" role="img" aria-label="${escapeHtml(label)}">${grid}${xLabels}${paths}</svg>${legend(series)}</figure>`;
}

/**
 * Batang vertikal (berkelompok bila >1 seri).
 * @param {{ labels: string[], series: {name, values, color?}[], format?, label, labelFormat?: (l)=>string, tipLabel?: (l)=>string }} o
 */
export function barChart({ labels, series, format = formatNumber, label, labelFormat = (l) => l, tipLabel = (l) => l }) {
  if (!labels.length) return emptyBox('Tidak ada data pada periode ini.');
  const all = series.flatMap((s) => s.values);
  const max = niceMax(Math.max(0, ...all));
  const innerW = W - PAD.left - PAD.right;
  const innerH = H - PAD.top - PAD.bottom;
  const { grid } = axes(labels, max, shortNum);
  const slot = innerW / labels.length;
  const groupW = Math.min(slot * 0.7, 28 * series.length + 8);
  const barW = groupW / series.length;
  const every = labels.length > 12 ? 2 : 1;
  const bars = labels
    .map((l, i) => {
      const x0 = PAD.left + slot * i + (slot - groupW) / 2;
      const rects = series
        .map((s, si) => {
          const v = s.values[i] ?? 0;
          const h = (innerH * v) / max;
          return `<rect x="${x0 + si * barW + 1}" y="${PAD.top + innerH - h}" width="${Math.max(2, barW - 2)}" height="${Math.max(0, h)}" rx="3" fill="${s.color ?? CHART_COLORS.primary}" data-tip="${escapeHtml(`${tipLabel(l)}${series.length > 1 ? ` · ${s.name}` : ''}: ${format(v)}`)}" tabindex="0" class="cursor-pointer outline-none"/>`;
        })
        .join('');
      const text = i % every === 0 ? `<text x="${PAD.left + slot * i + slot / 2}" y="${H - 8}" text-anchor="middle" font-size="11" fill="#64748b">${escapeHtml(labelFormat(l))}</text>` : '';
      return rects + text;
    })
    .join('');
  return `<figure class="relative" data-chart><svg viewBox="0 0 ${W} ${H}" class="block h-auto w-full" role="img" aria-label="${escapeHtml(label)}">${grid}${bars}</svg>${legend(series)}</figure>`;
}

function legend(series) {
  if (series.length < 2) return '';
  return `<figcaption class="mt-2 flex flex-wrap justify-center gap-x-4 gap-y-1 text-xs text-slate-600">${series
    .map((s) => `<span class="inline-flex items-center gap-1.5"><span class="h-2.5 w-2.5 rounded-sm" style="background:${s.color ?? CHART_COLORS.primary}"></span>${escapeHtml(s.name)}</span>`)
    .join('')}</figcaption>`;
}

/**
 * Donut + legenda.
 * @param {{ segments: {label, value, color}[], center?: string, centerLabel?: string, format?, label }} o
 */
export function donutChart({ segments, center, centerLabel = 'Total', format = formatNumber, label }) {
  const total = segments.reduce((s, x) => s + x.value, 0);
  if (!total) return emptyBox('Tidak ada data.');
  const r = 70;
  const c = 2 * Math.PI * r;
  let offset = 0;
  const arcs = segments
    .filter((s) => s.value > 0)
    .map((s) => {
      const len = (s.value / total) * c;
      const el = `<circle cx="100" cy="100" r="${r}" fill="none" stroke="${s.color}" stroke-width="26" stroke-dasharray="${len} ${c - len}" stroke-dashoffset="${-offset}" transform="rotate(-90 100 100)" data-tip="${escapeHtml(`${s.label}: ${format(s.value)} (${Math.round((s.value / total) * 100)}%)`)}" tabindex="0" class="cursor-pointer outline-none"/>`;
      offset += len;
      return el;
    })
    .join('');
  const items = segments
    .map(
      (s) => `<li class="flex items-center justify-between gap-3"><span class="flex min-w-0 items-center gap-2"><span class="h-2.5 w-2.5 shrink-0 rounded-full" style="background:${s.color}"></span><span class="truncate text-slate-700">${escapeHtml(s.label)}</span></span><span class="font-semibold whitespace-nowrap text-slate-900">${escapeHtml(format(s.value))} <span class="font-normal text-slate-500">(${Math.round((s.value / total) * 100)}%)</span></span></li>`,
    )
    .join('');
  return `<figure class="relative flex flex-col items-center gap-4 sm:flex-row sm:items-center" data-chart>
    <svg viewBox="0 0 200 200" class="h-40 w-40 shrink-0" role="img" aria-label="${escapeHtml(label)}">
      <circle cx="100" cy="100" r="${r}" fill="none" stroke="#f1f5f9" stroke-width="26"/>${arcs}
      <text x="100" y="98" text-anchor="middle" font-size="26" font-weight="700" fill="#0f172a">${escapeHtml(center ?? format(total))}</text>
      <text x="100" y="120" text-anchor="middle" font-size="12" fill="#64748b">${escapeHtml(centerLabel)}</text>
    </svg>
    <ul class="w-full min-w-0 flex-1 space-y-2 text-sm">${items}</ul>
  </figure>`;
}

/** Bar horizontal (peringkat / per kategori) – HTML agar label panjang tetap terbaca di layar kecil. */
export function hBarList({ items, color = CHART_COLORS.primary, format = formatNumber, label }) {
  if (!items.length) return emptyBox('Tidak ada data pada periode ini.');
  const max = Math.max(...items.map((i) => i.value), 1);
  return `<ul class="space-y-3" role="list" aria-label="${escapeHtml(label)}" data-chart>${items
    .map(
      (i) => `<li data-tip="${escapeHtml(`${i.label}: ${format(i.value)}`)}" class="cursor-default">
        <div class="mb-1 flex items-baseline justify-between gap-3 text-sm"><span class="min-w-0 truncate text-slate-700">${escapeHtml(i.label)}${i.sub ? ` <span class="text-xs text-slate-500">${escapeHtml(i.sub)}</span>` : ''}</span><span class="font-semibold whitespace-nowrap text-slate-900">${escapeHtml(format(i.value))}</span></div>
        <div class="h-2.5 rounded-full bg-slate-100"><div class="h-2.5 rounded-full" style="width:${Math.max(2, (i.value / max) * 100)}%;background:${color}"></div></div>
      </li>`,
    )
    .join('')}</ul>`;
}

/* ---------- tooltip (D-124) ---------- */

let tooltipReady = false;

/** Pasang sekali: hover (mouse) / tap (sentuh) / fokus (keyboard) pada elemen ber-data-tip di dalam [data-chart]. */
export function initChartTooltips() {
  if (tooltipReady || typeof document === 'undefined') return;
  tooltipReady = true;
  const tip = document.createElement('div');
  tip.setAttribute('role', 'tooltip');
  tip.setAttribute('data-chart-tooltip', '');
  tip.className = 'pointer-events-none fixed z-50 hidden rounded-md bg-slate-900 px-2.5 py-1.5 text-xs font-medium text-white';
  document.body.appendChild(tip);
  const show = (el) => {
    tip.textContent = el.getAttribute('data-tip');
    tip.classList.remove('hidden');
    const r = el.getBoundingClientRect();
    const tw = tip.offsetWidth;
    const left = Math.min(Math.max(8, r.left + r.width / 2 - tw / 2), window.innerWidth - tw - 8);
    tip.style.left = `${left}px`;
    tip.style.top = `${Math.max(8, r.top - tip.offsetHeight - 8)}px`;
  };
  const hide = () => tip.classList.add('hidden');
  const target = (e) => e.target instanceof Element && e.target.closest('[data-chart] [data-tip]');
  document.addEventListener('pointerover', (e) => {
    const el = target(e);
    if (el && e.pointerType === 'mouse') show(el);
  });
  document.addEventListener('pointerout', (e) => {
    if (target(e) && e.pointerType === 'mouse') hide();
  });
  document.addEventListener('click', (e) => {
    const el = target(e);
    if (el) show(el);
    else hide();
  });
  document.addEventListener('focusin', (e) => {
    const el = target(e);
    if (el) show(el);
  });
  document.addEventListener('focusout', hide);
  window.addEventListener('scroll', hide, { passive: true });
  window.addEventListener('hashchange', hide);
}
