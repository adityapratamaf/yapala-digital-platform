import { infoTip, tooltipAttrs } from '../../src/js/components/tooltip.js';
import { describe, expect, it } from 'vitest';
import { escapeHtml } from '../../src/js/core/dom.js';
import { icon, iconNames } from '../../src/js/core/icons.js';
import {
  formatCurrency,
  formatDate,
  formatDateTime,
  formatNumber,
  initials,
  pageList,
  parseIsoDate,
  toIsoDate,
} from '../../src/js/core/utils.js';
import { badge } from '../../src/js/components/badge.js';
import { button } from '../../src/js/components/button.js';
import { pagination, resultSummary } from '../../src/js/components/pagination.js';
import { dataTable, nextSort } from '../../src/js/components/table.js';
import { navigation } from '../../src/js/config/navigation.js';

describe('format Indonesia (D-015)', () => {
  it('formatDate', () => {
    expect(formatDate('2026-12-29')).toBe('29 Des 2026');
    expect(formatDate('2027-01-03')).toBe('03 Jan 2027');
    expect(formatDate(null)).toBe('-');
    expect(formatDate('bukan-tanggal')).toBe('-');
    expect(formatDate('2026-02-31')).toBe('-');
  });

  it('formatDateTime menghasilkan pola "DD Mmm YYYY, HH.mm"', () => {
    expect(formatDateTime('2026-12-29T08:30:00+07:00')).toMatch(/^\d{2} [A-Z][a-z]{2} \d{4}, \d{2}\.\d{2}$/);
  });

  it('tanggal tanpa waktu tidak bergeser zona waktu', () => {
    const d = parseIsoDate('2026-12-29');
    expect([d.getFullYear(), d.getMonth(), d.getDate()]).toEqual([2026, 11, 29]);
    expect(toIsoDate(d)).toBe('2026-12-29');
  });

  it('formatNumber dan formatCurrency', () => {
    expect(formatNumber(1234567)).toBe('1.234.567');
    expect(formatCurrency(150000)).toMatch(/^Rp\s150\.000$/);
    expect(formatCurrency(0)).toMatch(/^Rp\s0$/);
    expect(formatCurrency('150000')).toBe('-');
  });

  it('initials', () => {
    expect(initials('Aditya P. F.')).toBe('AP');
    expect(initials('')).toBe('');
  });

  it('pageList dengan elipsis', () => {
    expect(pageList(1, 33)).toEqual([1, 2, 3, '…', 33]);
    expect(pageList(17, 33)).toEqual([1, '…', 16, 17, 18, '…', 33]);
    expect(pageList(33, 33)).toEqual([1, '…', 31, 32, 33]);
    expect(pageList(1, 1)).toEqual([1]);
    expect(pageList(2, 4)).toEqual([1, 2, 3, 4]);
  });
});

describe('keamanan template', () => {
  it('escapeHtml', () => {
    expect(escapeHtml('<img src=x onerror="a()">')).toBe('&lt;img src=x onerror=&quot;a()&quot;&gt;');
    expect(escapeHtml(null)).toBe('');
  });

  it('komponen meng-escape teks dinamis', () => {
    expect(badge({ label: '<b>x</b>' })).not.toContain('<b>');
    expect(button({ label: '<script>' })).not.toContain('<script>');
    const html = dataTable({ columns: [{ key: 'name', label: 'Nama' }], rows: [{ id: '1', name: '<i>x</i>' }] });
    expect(html).not.toContain('<i>x</i>');
  });
});

describe('ikon', () => {
  it('semua ikon terdaftar dapat dirender', () => {
    iconNames().forEach((name) => expect(icon(name)).toMatch(/^<svg[\s\S]+<\/svg>$/));
  });
  it('ikon tidak terdaftar → string kosong', () => {
    expect(icon('tidak-ada')).toBe('');
  });
  it('ukuran dan aksesibilitas', () => {
    expect(icon('bell', { size: 'sm' })).toContain('width="16"');
    expect(icon('bell')).toContain('aria-hidden="true"');
    expect(icon('bell', { label: 'Notifikasi' })).toContain('aria-label="Notifikasi"');
  });
});

describe('navigasi (D-002)', () => {
  it('Logistik memiliki enam submenu sesuai urutan dokumen', () => {
    const logistik = navigation.find((n) => n.key === 'logistik');
    expect(logistik.children.map((c) => c.label)).toEqual(['Inventaris', 'Transaksi', 'Stock Opname', 'Perawatan', 'Katalog', 'Laporan']);
  });
  it('module masa depan disabled tanpa route', () => {
    const future = navigation.filter((n) => n.comingSoon);
    expect(future.map((n) => n.label)).toEqual(['Keanggotaan', 'Pendidikan', 'Kegiatan', 'Administrasi']);
    future.forEach((n) => expect(n.path).toBeUndefined());
  });
  it('tidak ada menu Pengaturan atau Laporan top-level', () => {
    const labels = navigation.map((n) => n.label);
    expect(labels).not.toContain('Pengaturan');
    expect(labels).not.toContain('Laporan');
  });
});

describe('table & pagination', () => {
  const columns = [{ key: 'name', label: 'Nama', sortable: true }];
  const rows = [{ id: 'A-1', name: 'Satu' }, { id: 'A-2', name: 'Dua' }];

  it('memakai rowKey stabil, bukan index', () => {
    const html = dataTable({ columns, rows, selectable: true });
    expect(html).toContain('data-row-id="A-1"');
    expect(html).toContain('data-row-id="A-2"');
  });

  it('merender tabel (≥ md) dan kartu (< md)', () => {
    const html = dataTable({ columns, rows });
    expect(html).toContain('hidden overflow-x-auto md:block');
    expect(html).toContain('md:hidden');
  });

  it('aria-sort pada kolom yang diurutkan', () => {
    expect(dataTable({ columns, rows, sort: { by: 'name', order: 'desc' } })).toContain('aria-sort="descending"');
  });

  it('nextSort berganti asc ↔ desc', () => {
    expect(nextSort(null, 'name')).toEqual({ by: 'name', order: 'asc' });
    expect(nextSort({ by: 'name', order: 'asc' }, 'name')).toEqual({ by: 'name', order: 'desc' });
    expect(nextSort({ by: 'name', order: 'desc' }, 'qty')).toEqual({ by: 'qty', order: 'asc' });
  });

  it('pagination menandai halaman aktif dan menonaktifkan tombol di batas', () => {
    const html = pagination({ meta: { page: 1, page_size: 10, total_items: 328, total_pages: 33 } });
    expect(html).toContain('aria-current="page"');
    expect(html).toMatch(/data-page="0"[^>]*disabled/);
    expect(html).toContain('data-page="33"');
  });

  it('resultSummary', () => {
    expect(resultSummary({ meta: { page: 2, page_size: 10, total_items: 328, total_pages: 33 }, itemLabel: 'inventaris' })).toContain(
      'Menampilkan 11 – 20 dari 328 inventaris',
    );
    expect(resultSummary({ meta: { page: 1, page_size: 10, total_items: 0, total_pages: 1 }, itemLabel: 'inventaris' })).toContain('Tidak ada inventaris');
  });
});

describe('tooltip (D-079)', () => {
  it('infoTip: tombol ikon dengan data-tooltip, aria-label, dan penanda info murni', () => {
    const html = infoTip({ text: 'Termasuk yang "terlambat" <b>', label: 'Berjalan' });
    expect(html).toContain('type="button"');
    expect(html).toContain('data-tooltip-only');
    expect(html).toContain('data-tooltip="Termasuk yang &quot;terlambat&quot; &lt;b&gt;"');
    expect(html).toContain('aria-label="Berjalan: Termasuk yang &quot;terlambat&quot; &lt;b&gt;"');
  });
  it('tooltipAttrs menghasilkan atribut ter-escape', () => {
    expect(tooltipAttrs('A & B')).toBe(' data-tooltip="A &amp; B"');
  });
});
