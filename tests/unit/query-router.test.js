import { describe, expect, it, vi } from 'vitest';
import { buildHash, parseHash, parseQuery, stringifyQuery } from '../../src/js/core/query.js';
import { createMemoryLocationAdapter } from '../../src/js/core/location.js';
import { createRouter } from '../../src/js/router.js';

describe('query string (D-004)', () => {
  it('parse hash dengan path dan query', () => {
    expect(parseHash('#/logistik/inventaris/detail?id=EQP-001')).toEqual({
      path: '/logistik/inventaris/detail',
      query: { id: 'EQP-001' },
    });
  });

  it('normalisasi path kosong dan trailing slash', () => {
    expect(parseHash('')).toEqual({ path: '/', query: {} });
    expect(parseHash('#')).toEqual({ path: '/', query: {} });
    expect(parseHash('#/dashboard/').path).toBe('/dashboard');
    expect(parseHash('#logistik').path).toBe('/logistik');
  });

  it('key berulang menjadi array', () => {
    expect(parseQuery('?status=A&status=B&page=2')).toEqual({ status: ['A', 'B'], page: '2' });
  });

  it('stringify mengabaikan nilai kosong dan mengurutkan key', () => {
    expect(stringifyQuery({ page: 2, search: '', b: null, status: ['A', 'B'], a: 'x' })).toBe('?a=x&page=2&status=A&status=B');
    expect(stringifyQuery({})).toBe('');
  });

  it('round-trip build → parse', () => {
    const hash = buildHash('/logistik/peminjaman', { search: 'tenda dome', page: 3 });
    expect(parseHash(hash)).toEqual({ path: '/logistik/peminjaman', query: { page: '3', search: 'tenda dome' } });
  });
});

describe('router', () => {
  const pageA = { render: () => 'A' };
  const routes = [
    { path: '/dashboard', title: 'Dashboard', navKey: 'dashboard', breadcrumb: [], page: pageA },
    { path: '/logistik/inventaris', title: 'Inventaris', navKey: 'logistik.inventaris', breadcrumb: [], page: pageA },
  ];
  const notFound = { path: null, title: '404', breadcrumb: [], page: pageA };

  function setup(initial = '#/') {
    const location = createMemoryLocationAdapter(initial);
    const router = createRouter({ location, routes, notFound, redirects: { '/': '/dashboard' } });
    const onChange = vi.fn();
    router.onChange(onChange);
    router.start();
    return { router, location, onChange };
  }

  it('redirect "/" ke /dashboard', () => {
    const { onChange } = setup('#/');
    expect(onChange).toHaveBeenLastCalledWith(expect.objectContaining({ path: '/dashboard', matched: true }));
  });

  it('route tidak dikenal → notFound', () => {
    const { onChange } = setup('#/tidak-ada');
    const last = onChange.mock.calls.at(-1)[0];
    expect(last.route).toBe(notFound);
    expect(last.matched).toBe(false);
  });

  it('navigate membawa query identifier', () => {
    const { router, onChange } = setup('#/dashboard');
    router.navigate('/logistik/inventaris', { id: 'EQP-001' });
    expect(onChange).toHaveBeenLastCalledWith(expect.objectContaining({ path: '/logistik/inventaris', query: { id: 'EQP-001' } }));
  });

  it('updateQuery menggabungkan dan menghapus nilai kosong', () => {
    const { router, onChange } = setup('#/logistik/inventaris?page=3&search=tali');
    router.updateQuery({ search: undefined, page: 1, status: ['A'] });
    expect(onChange.mock.calls.at(-1)[0].query).toEqual({ page: '1', status: 'A' });
  });

  it('href menghasilkan hash', () => {
    const { router } = setup();
    expect(router.href('/logistik/katalog', { id: 'CAT-1' })).toBe('#/logistik/katalog?id=CAT-1');
  });
});
