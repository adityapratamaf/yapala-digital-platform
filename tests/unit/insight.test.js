import { describe, expect, it } from 'vitest';
import { buildSeedDb, handle, insightPeriod, insightPrompt, INSIGHT_SECTIONS, parseInsightText } from '../../src/gas/server/index.js';

/* AI Insight – bagian murni (D-127 s.d. D-129). Pemanggilan Gemini ada di src/gas/Insight.js (tidak diuji di Node). */

const answer = (over = {}) => JSON.stringify(Object.fromEntries(INSIGHT_SECTIONS.map((k) => [k, { points: ['Poin satu 12 unit.', 'Poin dua.'], suggestion: 'Saran.', ...over }])));

describe('periode & prompt', () => {
  it('6 bulan terakhir, semua lokasi', () => {
    expect(insightPeriod('2027-01-01')).toEqual({ date_from: '2026-08-01', date_to: '2027-01-01' });
    expect(insightPeriod('2026-12-31')).toEqual({ date_from: '2026-07-01', date_to: '2026-12-31' });
  });

  it('prompt memuat angka laporan tetapi TIDAK memuat nama orang / nomor HP (D-128)', () => {
    const db = buildSeedDb();
    const { prompt } = insightPrompt(db, '2027-01-01');
    expect(prompt).toContain('"total":156');
    expect(prompt).toContain('CLB-004-0001');
    const personal = [
      ...db.transactions.flatMap((t) => [t.borrower_name, t.pic_name, t.pic_phone]),
      ...db.maintenances.flatMap((m) => [m.executor_name, m.pic_name, m.pic_phone]),
      ...db.stockOpnames.map((o) => o.organizer_name),
    ].filter(Boolean);
    personal.forEach((p) => expect(prompt).not.toContain(p));
  });
});

describe('parseInsightText', () => {
  it('menerima JSON (boleh dibungkus ```json), merapikan spasi, maks 4 poin', () => {
    const res = parseInsightText(`\`\`\`json\n${answer({ points: ['a  b', 'c', 'd', 'e', 'f'] })}\n\`\`\``);
    expect(res.inventaris).toEqual({ points: ['a b', 'c', 'd', 'e'], suggestion: 'Saran.' });
    expect(Object.keys(res)).toEqual(INSIGHT_SECTIONS);
  });

  it('bukan JSON / bagian kurang → error (dicatat FAILED, kartu nonaktif)', () => {
    expect(() => parseInsightText('Halo')).toThrow('bukan JSON');
    expect(() => parseInsightText(answer({ suggestion: '' }))).toThrow('tidak lengkap');
  });
});

describe('report.insight membaca baris AI_INSIGHTS hari ini', () => {
  const today = new Date();
  const iso = `${today.getFullYear()}-${String(today.getMonth() + 1).padStart(2, '0')}-${String(today.getDate()).padStart(2, '0')}`;
  const sections = parseInsightText(answer());

  it('OK hari ini → available; FAILED terbaru → nonaktif; kemarin → belum dibuat', () => {
    const db = buildSeedDb();
    const row = (over) => ({ id: 'AIN-1', generated_date: iso, generated_at: `${iso}T06:00:00+07:00`, period_from: '2026-08-01', period_to: iso, status: 'OK', model: 'm', sections, error: '', ...over });
    const read = (rows) => handle('report.insight', {}, { ...db, aiInsights: rows }, { name: 'x' }).response.data;
    expect(read([row()])).toMatchObject({ available: true, sections: { transaksi: { suggestion: 'Saran.' } } });
    expect(read([row(), row({ id: 'AIN-2', generated_at: `${iso}T07:00:00+07:00`, status: 'FAILED', sections: null })])).toEqual({ available: false, reason: 'FAILED' });
    expect(read([row({ generated_date: '2020-01-01' })])).toEqual({ available: false, reason: 'NOT_GENERATED' });
  });
});
